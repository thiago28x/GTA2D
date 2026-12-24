import { expect, mock, test } from 'bun:test';
import * as THREE from './vendor/three.module.min.js';
import { interiorCast } from '../shared/interior-life.js';
import {homeFurnitureSites} from '../shared/home-routines.js';
import {installNpcPixelCanvas} from '../scripts/test-fixtures/npc-pixel-canvas.mjs';
mock.module('three',()=>THREE);
const {InteriorPeople}=await import('./interior-people.js');

// Both overnight features overlay the same interior NPC renderer. Assert that
// a public shopper and a private home guest do not borrow each other's props
// or leave hand resources behind as the player switches between interiors.
test('public shopping and the private home guest use independent pose props and cleanup',()=>{
  const fixture=installNpcPixelCanvas(THREE);
  let shop,home;
  try {
    const publicRoot=new THREE.Group();
    shop=new InteriorPeople(publicRoot,interiorCast('grocery'),'grocery');
    const shopper=shop.actors.find(entry=>entry.actor.routine==='browse');
    expect(shopper.browseSample).toBeTruthy();
    let visible=false;
    for(let i=0;i<250;i++){
      shop.tick(i/20,{x:shopper.actor.x+.8,z:shopper.actor.z+.8});
      visible ||= shopper.browseSample.visible;
    }
    expect(visible).toBe(true);
    const sample=shopper.browseSample;
    expect(sample.parent).toBe(shopper.built.parts.rightHandMount);
    shop.dispose();shop=null;
    expect(sample.parent).toBeNull();

    const type='trailer_gulfstream',site=homeFurnitureSites(type).find(x=>x.action.id==='read' && x.seat);
    expect(site).toBeTruthy();
    const actor={id:'private-guest',npcId:'companion:kandy',presetId:'night_clubber',companion:true,
      ...site.seat,routine:'home_routine',homeRoutine:{id:'read',fixtureId:site.fixtureId,ms:site.action.ms}};
    const homeRoot=new THREE.Group();
    home=new InteriorPeople(homeRoot,[actor],type);
    const entry=home.actors[0];
    for(let i=0;i<40;i++)home.tick(i/20,{x:actor.x+1.5,z:actor.z+1.5});
    expect(entry.browseSample).toBeNull();
    expect(entry.homeHand).toBeTruthy();
    const book=entry.homeHand;
    expect(book.parent).toBe(entry.built.parts.rightHandMount);
    home.removeCompanion(actor.id);
    expect(book.parent).toBeNull();
    expect(entry.homeHand).toBeNull();
    expect(home.actors).toHaveLength(0);
    home.dispose();home=null;
  } finally {
    shop?.dispose();home?.dispose();fixture.restore();
  }
});
