// All asynchronous board operations use an account/view snapshot. List reads
// can be superseded; writes cannot be undone by aborting their HTTP response.
export class FeatureBoardState {
  constructor(token = null) {
    this.token = token;
    this.account = 0;
    this.view = 0;
    this.listRevision = 0;
    this.read = null;
    this.rows = [];
    this.offset = 0;
    this.hasMore = false;
    this.pending = new Map();
    this.disclosure = new Map();
  }
  setAccount(token) {
    if (this.token === token) return false;
    this.token = token;
    this.account++;
    this.pending.clear();
    this.disclosure.clear();
    this.resetView();
    return true;
  }
  resetView() {
    this.invalidateRead();
    this.view++;
    this.rows = [];
    this.offset = 0;
    this.hasMore = false;
  }
  invalidateRead() {
    this.read?.controller.abort();
    this.read = null;
  }
  beginRead(append = false) {
    this.invalidateRead();
    return this.read = {
      account: this.account, view: this.view, token: this.token, append,
      offset: append ? this.offset : 0, controller: new AbortController(),
    };
  }
  isCurrentRead(read) {
    return this.read === read && this.account === read.account && this.view === read.view;
  }
  completeRead(read, payload) {
    if (!this.isCurrentRead(read)) return false;
    const rows = Array.isArray(payload) ? payload : payload?.items;
    if (!Array.isArray(rows)) throw new TypeError("Invalid feature board response");
    const unique = new Map(read.append ? this.rows.map((row) => [row.id, row]) : []);
    for (const row of rows) unique.set(row.id, row);
    this.rows = [...unique.values()];
    this.offset = read.offset + rows.length;
    this.hasMore = rows.length > 0 && !Array.isArray(payload) && payload.hasMore === true;
    this.listRevision++;
    this.read = null;
    return true;
  }
  failRead(read) {
    if (!this.isCurrentRead(read)) return false;
    this.read = null;
    return true;
  }
  beginWrite(id) {
    if (this.pending.has(id)) return null;
    const write = { id, account: this.account, view: this.view, token: this.token, listRevision: this.listRevision };
    this.pending.set(id, write);
    return write;
  }
  isCurrentWrite(write) {
    return this.account === write.account && this.pending.get(write.id) === write;
  }
  finishWrite(write) {
    if (!this.isCurrentWrite(write)) return false;
    this.pending.delete(write.id);
    return true;
  }
  sameList(write) {
    return write.view === this.view && write.listRevision === this.listRevision;
  }
  patchRow(row) {
    this.rows = this.rows.map((old) => old.id === row.id ? row : old);
  }
  removeRow(id, forget = true) {
    this.rows = this.rows.filter((row) => row.id !== id);
    if (forget) this.disclosure.delete(id);
  }
  rowView(id) {
    if (!this.disclosure.has(id)) this.disclosure.set(id, { open: null, expanded: false, draft: "" });
    return this.disclosure.get(id);
  }
}
