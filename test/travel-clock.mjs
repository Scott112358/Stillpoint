import test from 'node:test';
import assert from 'node:assert/strict';
import {TimeSystem} from '../src/core/time.js';
import {beginRun,endRun,tickClock} from '../src/core/travel-clock.js';
import {advanceSystem} from '../src/core/observe-time.js';

function town(){
  return {time:new TimeSystem({timeScale:20,startHour:6}),brain:{fastForward:false},observer:{rate:1}};
}

test('six hours of rest end on the target, with six hours of ordinary travel and no queued inference',()=>{
  const c=town(),t=c.time,start=t.worldSeconds,run=beginRun(c,'rest',start+21600,4);
  assert.equal(c.brain.fastForward,true);
  let walked=0,hours=0;
  const driver={update(dt){assert.ok(dt<=.100001);walked+=dt}};
  while(t.worldSeconds<run.target) {
    tickClock(c,.041);
    advanceSystem(c,'life',driver,.041);
    hours+=t.worldDt/3600;
  }
  tickClock(c,.035);
  assert.equal(t.worldSeconds-start,21600);
  assert.ok(Math.abs(walked-1080)<1e-7);
  assert.ok(Math.abs(hours-6)<1e-7);
  assert.equal(t.timeScale,20);
  endRun(c,run);
  assert.equal(c.brain.fastForward,false);
  tickClock(c,.02);
  assert.equal(t.worldSeconds,start+21600+.4);
});

test('an interrupted wait handles menu holds, preserves prior simulation mode and cannot end a newer wait',()=>{
  const c=town(),t=c.time,start=t.worldSeconds;
  c.brain.fastForward=true;
  const run=beginRun(c,'wait',start+3600,2);
  assert.equal(beginRun(c,'rest',start+10,4),undefined);
  t.holdBy('menu',true); tickClock(c,.05);
  assert.equal(t.worldSeconds,start);
  t.holdBy('menu',false); tickClock(c,.05);
  assert.equal(t.worldSeconds,start+50);
  endRun(c,run);
  assert.equal(c.brain.fastForward,true);
  const newer=beginRun(c,'wait',start+500,2);
  endRun(c,run);assert.equal(t.travelRun,newer);endRun(c,newer);
  t.setPaused(true,'load');
  assert.equal(beginRun(c,'wait',start+500,3),undefined);
  tickClock(c,.05);
  assert.equal(t.worldSeconds,start+50);
  assert.equal(t.extraLived,1);
});

test('cars and people share crossing steps with one final draw, schedules receive one complete interval',()=>{
  const c=town(),t=c.time;
  const events=[],actor=k=>({update(dt){events.push([k,t.subFrame,dt,t.worldDt])}});
  t.update(.25);
  advanceSystem(c,'life',actor('car'),.01,actor('pedestrian'));
  advanceSystem(c,'lives',actor('shift'),.01);
  assert.deepEqual(events.map(x=>x.slice(0,2)),[
    ['car',true],['pedestrian',true],['car',true],['pedestrian',true],
    ['car',false],['pedestrian',false],['shift',false]]);
  assert.equal(events.at(-1)[3],5);
  assert.throws(()=>advanceSystem(c,'life',actor('car'),.01,{update(){throw Error('interrupted')}}));
  assert.equal(t.subFrame,false);assert.equal(t.simDt,.25);assert.equal(t.worldDt,5);
});
