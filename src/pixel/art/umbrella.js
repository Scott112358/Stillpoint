import { ink, shade, glow } from './ink.js';

// Draw in the moving upper body's coordinates. The side view is mirrored
// with the rest of the figure, so the shaft always clears the nose.
export function drawUmbrella(B,L,P,colour) {
  const {g,oval,line,path,grad,cloth}=B;
  const sleeve=L.coat?.color||L.top, short=!L.coat&&L.sleeves==='short';
  const shoulder=P.side?0:13*L.build.w;
  const grip=(P.side?26:24)+(L.kid?2:0);
  const arm=(P.side?'M0 45 Q2 53 7 57 Q13 58 ':'M'+shoulder+' 45 Q18 48 18 57 Q20 57 ')+(grip-2)+' 50';
  line(arm,ink,10.5);
  line(arm,cloth(short?L.skin:sleeve,12,46,2,14),8);
  if(short)line('M'+shoulder+' 45 l'+(P.side?2:4)+' 6',sleeve,9);
  else oval(grip-3,52,4,3.3,shade(sleeve,.23),ink,.9);

  // Steel shaft, crook, fingers and thumb, in depth order.
  g.save();g.translate(grip,47);
  line('M0 8 L2 -46',ink,3.1);
  line('M-.35 5 L1.65 -46','#e3d7b9',1.2);
  const crook='M0 3 V9 C0 16 8 16 8 10';
  line(crook,ink,4.3);line(crook,'#ba743e',2.4);
  line('M1 12 Q5 16 7 11','#f2bf70',1);
  oval(0,0,4.25,4.8,cloth(L.skin,-2,-4,4,8),ink,1.2);
  oval(-2.9,-1.6,2,2.6,glow(L.skin,.1),shade(L.skin),.8);
  line('M1 0 h2 M1 2 h1.5',shade(L.skin),.8);
  g.restore();

  // Keep the crown inside the 32 by 42 sprite even at the top of a run.
  g.save();
  g.translate(P.side&&P.run?-2:3,-3);
  g.scale(1.06,.89);
  line('M0 -14 V-20',ink,3);
  oval(0,-19.5,1.2,1.3,'#e4bb77');
  const hem='M-41 11 Q-33 4 -25 11 Q-13 4 0 11 Q13 4 25 11 Q33 4 41 11';
  const dome=hem+' C35 -10 16 -16 0 -16 C-16 -16 -35 -10 -41 11 Z';
  path(dome,grad(-6,-17,0,12,glow(colour,.41),colour,shade(colour,.46)),ink,2);
  path('M0 -16 Q-21 -13 -25 11 Q-13 4 0 11Z',
       grad(-10,-14,-10,10,glow(colour,.52),glow(colour,.13),shade(colour,.2)),null);
  path('M0 -16 Q21 -13 25 11 Q33 4 41 11 C35 -10 16 -16 0 -16Z',shade(colour,.3),null);
  line('M-25 11 Q-21 -13 0 -16 Q21 -13 25 11 M0 -16 V11',shade(colour,.56),1);
  line('M-31 -4 Q-26 -9 -19 -10 M-16 -6 L-13 -9 M5 -12 Q13 -9 15 -5',glow(colour,.68),1.7);
  line(hem,ink,2.7);line(hem,glow(colour,.68),1.2);
  for(const x of [-41,-25,0,25,41])oval(x,11,1.3,1.5,'#e8c887',ink,.9);
  g.restore();
}
