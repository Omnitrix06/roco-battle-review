import {selectSpirit,selectFourSkill,createProductInitialState} from './state/calculator-session.js';
import {normalizeNatureId} from './domain/natures.js';
import {calculatePanelStat} from './domain/stat.js';
import {getNatureMultipliers} from './domain/natures.js';
export function bindReplay(snapshot,dispatch,setActiveDirection,stateRef) {
  const keys=['hp','physicalAttack','magicalAttack','physicalDefense','magicalDefense','speed'];
  window.reviewAdapter={
    read(){return stateRef.current.sides},
    health(){return stateRef.current.directions},
    load(pair){
      const initialState=createProductInitialState(snapshot);
      let next=initialState;
      const used=[],hpChanges=[];
      for(const [index,side] of ['attacker','defender'].entries()){
        const item=pair[index],spirit=snapshot.spirits.find(x=>x.fullName===item.full);
        if(!spirit)throw new Error('国服当前数据没有 '+item.full);
        next=selectSpirit(next,{initialState,side,snapshot,spiritId:spirit.id}).state;
        let value=next.sides[side];
        const nature=normalizeNatureId(item.nature||'neutral');
        const displayIvs=Object.fromEntries(keys.map((k,i)=>[k,item.iv.includes(i)?60:0]));
        const max=calculatePanelStat({kind:'hp',race:spirit.raceStats.hp,displayIv:displayIvs.hp,natureMultiplier:getNatureMultipliers(nature).hp||1});
        const hp=Math.min(max,Math.max(0,item.hp??Math.round(max*item.percent/100)));
        value={...value,nature,displayIvs,currentHp:hp,context:{...value.context,currentHpPercent:hp*100/max},skills:{four:[null,null,null,null],single:null}};
        next={...next,sides:{...next.sides,[side]:value}};
        for(const [slot,name] of item.skills.slice(0,4).entries()){
          const skill=snapshot.skills.find(x=>x.name===name);
          if(skill)next=selectFourSkill(next,{index:slot,side,snapshot,skillId:skill.id}).state;
        }
        const key=index===0?'reverse':'forward';
        hpChanges.push({key,hp,max});
        used.push(item.full+' · '+hp+'/'+max);
      }
      for(const {key,hp,max} of hpChanges){
        const incoming=next.directions[key];
        next={...next,directions:{...next.directions,[key]:{...incoming,currentHp:hp,context:{...incoming.context,currentHpPercent:hp*100/max}}}};
      }
      dispatch({type:'state/replace',value:next,remember:false});
      setActiveDirection('forward');
      return used.join('　对　');
    }
  };
  return ()=>{delete window.reviewAdapter};
}
