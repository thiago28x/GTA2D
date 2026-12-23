// The in-game interaction panel is public to authenticated players, not an
// account-detail read. Keep the projection free of mail, role, attribution,
// login timestamps and other private/security fields.
import { normalizePlayerMesh } from "../../data/player-meshes.js";

export const memoryProfileMethods = {
  async getPublicPlayerProfile(targetId,viewerId) {
    const p=this.players.get(targetId);
    if (!p || p.banned) return null;
    return {
      id:p.id,username:p.username,level:p.level??1,playerMesh:normalizePlayerMesh(p.playerMesh),
      counters:{...p.crimeCounters},lifetime:{...p.stats},
      isFriend:targetId!==viewerId && await this.areFriends(viewerId,targetId),
    };
  },
};

export const pgProfileMethods = {
  async getPublicPlayerProfile(targetId,viewerId) {
    const [p]=await this.sql`SELECT p.id,p.username,p.level,p.player_mesh,p.stats,
      p.crime_kills,p.crime_missions,p.crime_fares,p.crime_arrests,p.crime_escapes,p.crime_cars_stolen,
      CASE WHEN p.id=${viewerId} THEN false ELSE EXISTS(
        SELECT 1 FROM friendships f WHERE f.status='accepted' AND
          ((f.requester_id=${viewerId} AND f.addressee_id=p.id) OR
           (f.addressee_id=${viewerId} AND f.requester_id=p.id))
      ) END AS is_friend
      FROM players p WHERE p.id=${targetId} AND NOT p.banned`;
    if (!p) return null;
    return {
      id:p.id,username:p.username,level:Number(p.level),playerMesh:normalizePlayerMesh(p.player_mesh),
      counters:{kills:Number(p.crime_kills),missions:Number(p.crime_missions),fares:Number(p.crime_fares),
        arrests:Number(p.crime_arrests),escapes:Number(p.crime_escapes),carsStolen:Number(p.crime_cars_stolen)},
      lifetime:p.stats??{},isFriend:!!p.is_friend,
    };
  },
};
