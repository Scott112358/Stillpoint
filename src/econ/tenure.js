import { villageText } from '../core/village-name.js';
// Public covenants follow a completed site across moves, vacancies and reloads.
export const developmentUse=(E,id)=>E.ctx?.town?.council?.tenure?.(id)?.kind;
export const shelter=(E,id)=>!!E.ctx?.generations?.moves?.shelter?.(id);
export function protectedHome(E,id){
  const kind=developmentUse(E,id);
  return kind==='social'||kind==='retirement'||shelter(E,id);
}
export function publicRent(E,id,bank){
  const kind=developmentUse(E,id);
  if(shelter(E,id))return 0;
  const percent=kind==='social'?55:kind==='retirement'?75:100;
  return Math.round(bank*percent)/100;
}
export function homeFact(E,id){
  if(shelter(E,id))return id==='park'?'You currently have nowhere permanent to sleep.':'You are staying in temporary accommodation.';
  const kind=developmentUse(E,id);
  if(kind==='social')return 'You rent a council home at a social rent.';
  if(kind==='retirement')return 'You live in council retirement housing.';
  return villageText('You rent from Merrowby Savings Bank.');
}
