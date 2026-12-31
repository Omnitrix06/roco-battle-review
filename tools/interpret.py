"""Join game UI observations by pet and time. No episode-specific answers or timeline."""
from collections import Counter, defaultdict
import difflib, re

def mode(seq,default=None):
    c=Counter(seq)
    return c.most_common(1)[0][0] if c else default

def banners(data,db):
    from tools.recognize import close,ROOT
    import json
    names=data['names']
    skills=list(db['skills'])+['聚能']
    # 用当前计算器的可学技能与能耗消歧。只有技能文字也匹配、或能耗和字数只剩一种技能时采纳。
    path=ROOT/'计算器/data/runtime.json'
    learn={}
    if path.exists():
        catalog=json.loads(path.read_text('utf-8-sig'))
        ids={p['id']:p['fullName'] for p in catalog['spirits'] if p['fullName'] in names}
        for rec in catalog['learnsets']:
            if rec['spiritId'] not in ids:continue
            s=[catalog['skills'][i] for i in rec['skillIds']]
            learn[ids[rec['spiritId']]]={**{k['name']:k['cost'] for k in s},'聚能':0}
    def identify(s,side):
        pets=[x.split('（')[0] for x in names[side*6:side*6+6]]
        s=re.split('的|召.了',s)[-1]
        labels=pets+data.get('aliases',[])[side*6:side*6+6]
        v=close(s,[x for x in labels if x])
        if v:return labels.index(v)%6+side*6
    result=[]
    switches=data.get('switches',[])
    for t,side,y,n,texts in data['actions']:
        pets=[];moves=[];summon=False;votes=[];tails=[]
        for text in texts:
            if re.search('召.了|.唤了',text):
                summon=True;pets.append(identify(text,side))
                continue
            pair=re.split('使出(?:了)?|便出了|出了',text,maxsplit=1)
            if len(pair)<2:continue
            hero,tail=pair
            pets.append(identify(hero,side))
            m=re.search('[0-9]',tail)
            if m:votes.append(int(m[0]))
            tail=re.split('应对|[★☆0-9]',tail)[-1].strip('了！#售!?？。， ')
            tail=''.join(re.findall('[一-鿿]',tail))
            if len(tail)>=2:tails.append(tail)
        p=mode(v for v in pets if v!=None)
        prior=[q for u,q in switches if q//6==side and u<=t+.4]
        if not summon and prior:p=prior[-1]
        if p is None:p=next((r['p'] for r in reversed(result) if r['p']//6==side),None)
        if p is None:continue
        allowed=learn.get(names[p],{})
        cost=mode(votes)
        for tail in tails:
            exact=[s for s in skills if s in tail and (s in allowed or not allowed or len(s)>2)]
            if exact:moves.extend([max(exact,key=len)]*5);continue
            v=close(tail,list(allowed) if allowed else skills)
            if v:moves.append(v)
        move=mode(moves);inferred=False
        if not move and tails:
            nchar=mode(map(len,tails))
            opts=[s for s,c in allowed.items() if len(s)==nchar and (cost is None or c==cost)]
            partial=[s for s in opts if any(any(a==b for a,b in zip(s,tail)) for tail in tails if len(tail)==len(s))]
            if len(partial)==1 and len(tails)>1:move=partial[0]
            elif len(opts)==1 and cost!=None and len(tails)>1:move=opts[0]
            if move:inferred=True
        if not move and cost is not None and len(votes)>=2:
            # A final punctuation mark can be mistaken for an extra digit.
            options=[s for s,c in allowed.items() if c==cost and any(len(h)==len(s) for h in tails)]
            if len(options)==1:move=options[0];inferred=True
            else:
                prior={u for v,u,score in data.get('repeats',[]) if v==t and score>=.93}
                matches={e['skill'] for e in result if e['p']==p and e['t'] in prior and e.get('skill') in options}
                if len(matches)==1:move=matches.pop();inferred=True
        if not move and not (summon and p!=None):continue
        if any(t-q['t']<3.6 and q['p']==p and q.get('skill')==move for q in result):continue
        row=dict(t=t,p=p,enter=True)
        if move:row['skill']=move
        if inferred:row['skillSource']='文字与可学技能推断'
        if move=='愿力冲击':row['power']='愿力'
        result.append(row)
    # 用出场提示的时间修正头像在换场动画结束后才出现的延迟。
    for side in [0,1]:
        track=[(u,p) for u,p in switches if p//6==side]
        if not track:continue
        entries=[e for e in result if e['p']//6==side and not e.get('skill')]
        result=[e for e in result if e not in entries]
        for u,p in track[1:]:
            nearby=[e for e in entries if u-6.5<=e['t']<=u+1]
            start=next((e['t'] for e in nearby if e['p']==p),nearby[0]['t'] if len(nearby)==1 else u)
            result.append(dict(t=start,p=p,enter=True,source='在场头像'))
    # Require a new trait listed for the boss of the same evolution family.
    if path.exists():
        library={s['fullName']:s for s in catalog['spirits']}
        promoted=set()
        for u,side,_,_,texts in data['actions']:
            if side in promoted or not any('特性' in x for x in texts):continue
            p=next((q for t,q in reversed(switches) if t<=u and q//6==side),None)
            if p is None:continue
            old=library.get(names[p])
            if not old or old.get('formRole')!='final':continue
            candidates=[s for s in library.values() if s.get('formRole')=='boss' and s['evolutionFamilyId']==old['evolutionFamilyId'] and s['traitName']!=old['traitName'] and s['traitName'] and s['fullName'] in db['pets'] and sum(s['traitName'] in x for x in texts)>=2]
            if len(candidates)!=1:continue
            result.append(dict(t=u,p=p,power='首领化',form=candidates[0]['fullName'],source='首领特性'))
            promoted.add(side)
    return sorted(result,key=lambda r:r['t'])


def reads(data,db,rows):
    names=data['names'];hp=data['hp'][:]
    obs=data['hud']
    if not obs:raise ValueError('未找到对战血条，请提供含完整界面的录像。')
    intro=next((r[0] for i,r in enumerate(obs[:-4]) if obs[i+4][0]-r[0]<.7),obs[0][0])
    lead=[]
    for side in range(2):
        track=[p for t,p in data.get('switches',[]) if p//6==side]
        if track:
            lead.append(track[0]);continue
        first=next((r for r in rows if r['p']//6==side),None)
        pool=range(side*6,side*6+6)
        if first and first.get('skill'):p=first['p']
        else:
            from tools.recognize import close
            short=[names[i].split('（')[0] for i in pool]+data.get('aliases',[])[side*6:side*6+6]
            v=mode(close(name,short) for t,l,r,heads,_,_ in obs if t<(first or {'t':intro+8})['t'] for k,name in heads if k==side and close(name,short))
            p=short.index(v)%6+6*side if v else 6*side
        lead.append(p)
    def active(t,side):
        return next((r['p'] for r in reversed(rows) if r['t']<=t and r['p']//6==side),lead[side])
    # Recover misread selection numbers only from repeated HUD maxima that agree with a calculator tick.
    maxvotes=defaultdict(Counter)
    for t,l,r,_,digits,en in obs:
        i=active(t,0)
        for value,mx in digits:
            if abs(l/81-value/max(mx,1))<.05:maxvotes[i][mx]+=1
    for i,name in enumerate(names[:6]):
        if not name:continue
        race=db['pets'][name][1][0]
        allowed=[(((17*(race+iv)+5)//10+70)*sign+5)//10+100 for iv in (0,30) for sign in (9,10,12)]
        if hp[i] not in allowed:hp[i]=next((v for v,n in maxvotes[i].most_common() if n>=2 and v in allowed),0)
    return hp,lead,intro,active

def floating(data,t,until,side,allowed=None,single=False):
    candidates=defaultdict(list)
    for u,s,x,y,sc,d in data['floats']:
        if s!=side or not t<=u<until or sc<.55 or d.startswith('0') or len(d)>3:continue
        if len(d)==1 and (not single or sc<.71):continue
        if allowed and not allowed(int(d)):continue
        candidates[d].append((u,x,y,sc))
    scores=[]
    for d,records in candidates.items():
        # Vote across frames, suppress false readings far from the group, favor a full number over its suffix.
        records=max(([q for q in records if abs(q[1]-x)+abs(q[2]-y)<56 and abs(q[0]-u)<1] for u,x,y,_ in records),key=len)
        n=len(set(r[0] for r in records))
        peak=max(q[3] for q in records)
        if n<2 and (peak<.65 or not allowed):continue
        if n<3 and peak<.63:continue
        if peak<.7 and not allowed:continue
        if peak<.69 and n>=3 and max(z[0] for z in records)-min(z[0] for z in records)>1.15:continue
        score=(peak-.47)*min(5,n)**.6+len(d)*.055
        scores.append((score,int(d),records[0][0],n,peak))
    return max(scores) if scores else None

def interpret(data,db):
    if any(n not in db['pets'] for n in data['names']):raise ValueError('选宠列表中有未识别的宠物，请检查开场画面或在手动复盘中填写。')
    rows=banners(data,db)
    hp,lead,intro,active=reads(data,db,rows)
    names=data['names']
    obs=data['hud'];bench=data['bench'];entries=[];extra=[]
    def add(t,p,**kw):extra.append(dict(t=t,p=p,**kw))
    for r in rows:
        t=r['t'];side=r['p']//6
        if r.get('enter') and active(t-.001,side)!=r['p']:entries.append((t,r['p']))
    def leave(t,p):
        return next((u for u,q in entries if u>t and p//6==q//6 and q!=p),data['duration'])
    def attack(r):return db['skills'].get(r.get('skill'),[''])[0] in ('magical','physical','dual')
    def own(u,end,p):
        if not hp[p]:return None
        near=[r for r in obs if u<=r[0]<end]
        if not near:return None
        width=mode(r[1] for r in near)
        if not width and sum(r[1]==0 for r in near)>=4:return 0
        values=Counter()
        for t,l,_,_,digits,_ in near:
            for v,m in digits:
                if not 0<v<=hp[p] or abs(width/81-v/hp[p])>.033:continue
                if sum(a!=b for a,b in zip(str(m),str(hp[p])))<=1:values[v]+=1
        if values:
            valid=[v for v,n in values.items() if n>=2 or abs(width/81-v/hp[p])<.015]
            if valid:return min(valid,key=lambda v:abs((width-.38)/81-v/hp[p])-.001*min(4,values[v]))
    def enemy(u,end,p,reference=True):
        near=[r[2] for r in obs if u<=r[0]<end]
        if len(near)<3:return None
        width=mode(near)
        return round(100*width/81,1)
    def mult(type,q):
        c=db['chart'];k=c['types'].index(type);n=1
        for other in db['pets'][names[q]][0]:n*=c['matrix'][k][c['types'].index(other)]
        return n
    def pct(p):return round(100*current[p]/hp[p],2) if hp[p] else current[p]
    traits=[db.get('traits',{}).get(n) for n in names]
    def triggered(t,p,delay=.7):
        trait=traits[p]
        return bool(trait) and any(abs(u-t)<=delay and side==p//6 and any('特性' in x and trait in x for x in text) for u,side,y,n,text in data['actions'])
    def menu_value(t,p,q,sk,typ):
        # 录像中同一只精灵连续出招的间隙，读取已结算增益的技能威力，避免重复乘以倍率。
        # 仅跨越同招连续施放，攻击目标的属性倍率也必须相同。
        samples=defaultdict(list)
        for u,v,captions in data.get('menu',[]):
            if abs(t-u)>16 or active(u,0)!=p:continue
            if any(r['p']==p and r.get('skill') and r.get('skill')!=sk and min(u,t)<r['t']<max(u,t) for r in rows):continue
            if mult(typ,active(u,1))!=mult(typ,q):continue
            if max((difflib.SequenceMatcher(None,x,sk).ratio() for x in captions),default=0)>=.7:samples[v].append(u)
        if samples:
            key=max(samples,key=lambda n:len(samples[n]))
            if len(samples[key])>=2:return key,min(samples[key],key=lambda u:abs(t-u))
    current=[h or 100 for h in hp]
    freeze=Counter();weaken=Counter();elements=[set(),set()]
    buffs=defaultdict(lambda:[1,1]);marks=[0,0];burn={};uses=Counter();seen=set()
    # 仅独立记录稳定的血条读数。换宠、回血、持续扣血不能计入下一招的伤害。
    latest=[]
    for u,v in data.get('pct',[]):
        if u>=intro:latest.append((u,active(u,1),v,'血条数字'))
    for u,i,v in bench:latest.append((u,i,v,'场下精灵'))
    groups=[]
    for item in obs:
        u,l,r,*_=item
        if u<intro:continue
        i=active(u,0)
        if not hp[i]:continue
        if not groups or groups[-1][1]!=i or abs(l-groups[-1][2])>1 or u-groups[-1][3]>.6:
            groups.append([u,i,l,u])
        else:groups[-1][3]=u
    consumed=defaultdict(float)
    for u,i,width,end in groups:
        if end-u<.86:continue
        value=own(u,end+.01,i)
        if width==81 and end-u>=1.2 and (value is None or any(v==hp[i] for t,*_,digits,_ in obs if u<=t<=end for v,m in digits)):value=hp[i]
        if value is not None:latest.append((u,i,value,'生命读数'))
    latest.sort()
    def refresh(start,end):
        for u,i,v,source in latest:
            if not start<u<=end or v==current[i] or u<=consumed[i]:continue
            if i<6 and current[i] and v and abs(v-current[i])<=.021*hp[i]:
                w=mode(l for t,l,*_ in obs if u<=t<u+.7)
                if w and abs(w/81-current[i]/hp[i])<=abs(w/81-v/hp[i]):continue
            if i<6 and (current[i]==0 and not v or v and abs(v-current[i])<=1):continue
            if not current[i] and v>0 and traits[i]!='不朽':continue
            if i<6:add(u,i,health=v,source=source)
            elif source!='场下精灵':add(u,i,percent=v,source=source)
            current[i]=v
    # Chronological matching. Separate game status ticks from skill hits.
    for j,row in enumerate(rows):
        t,p=row['t'],row['p'];s=p//6;q=active(t,1-s)
        sk=row.get('skill');meta=db['skills'].get(sk)
        refresh(rows[j-1]['t'] if j else 0,t)
        if (t,p) in entries:
            prev=active(t-.001,s)
            if traits[prev]=='快充' and not s:add(t,prev,energy=10,source='快充')
            buffs[p]=[1,1];burn.pop(p,None);weaken[p]=0
            if traits[p]=='旧玩具' and triggered(t+2,p,2):
                layers=len(elements[s]);buffs[p]=[1+layers/10]*2
                add(t,p,status='强化',layers=layers,trait=traits[p])
        if row.get('form'):traits[p]=db['traits'].get(row['form'])
        if meta:elements[s].add(meta[1])
        if not sk:continue
        stop=min(t+8,leave(t,q),next((r['t'] for r in rows[j+1:] if r['p']//6==s and attack(r)),data['duration']))
        if meta and (poison:=re.fullmatch(r'敌方获得(\d+)层中毒。',meta[3] or '')):
            add(t,q,status='中毒',layers=int(poison[1]),source='技能效果推断')
        if sk=='速冻':
            marks[1-s]+=2;row['slow']=marks[1-s]
        if sk in ('魔法增效','力量增效','贮藏','叠加态'):
            gain={'魔法增效':[0,.7],'力量增效':[1,0],'贮藏':[1,1],'叠加态':[0,0]}[sk]
            buffs[p]=[a+b for a,b in zip(buffs[p],gain)]
            row.update(status='强化',layers=16 if sk=='叠加态' else 1)
        if sk=='水泡盾' and any(r.get('target')==p and abs(r['t']-t)<1.5 for r in rows[:j]):
            row.update(status='强化',layers=7);buffs[p][1]+=.7
        if sk=='飞羽':
            buffs[q]=[1,1];add(t,q,status='强化',layers=0)
        if sk in ('焚烧烙印','引燃'):
            n=10 if sk=='引燃' else 5*sum(marks)
            if sk=='焚烧烙印':marks=[0,0];row['clearMarks']=True
            if n:
                burn[q]=n;add(t,q,status='灼烧',layers=n)
        if attack(row):
            kind,typ,base,description=meta
            count=int((re.findall(r'(\d+)连击',description) or [1])[0])
            if s:
                pre=own(max(t-3, next((u for u,i in reversed(entries) if i==q and u<=t),0)),t+.4,q)
                if pre and abs(pre-current[q])>max(1,.021*hp[q]):
                    current[q]=pre;add(t,q,health=pre,source='命中前生命读数')
            before=pct(q)
            hit=floating(data,t+.1,stop,1-s)
            dmg=None;impact=None;source=None;after=None
            if not s:
                review=next((v for u,i,v in bench if i==q and u>t and u<next((r['t'] for r in rows[j+1:] if attack(r) and r['p']//6==s and active(r['t'],1-s)==q),data['duration'])),None)
                if hit:impact=hit[2]
                stable=stop if burn.get(q) else min(t+20,leave(t,q),next((r['t'] for r in rows[j+1:] if r['p']//6==s and attack(r)),data['duration']))
                after=enemy((impact or t+1.5)+1.5,stable,q)
                direct=mode(v for u,v in data.get('pct',[]) if (impact or t)+1.3<=u<stop and v<before)
                if direct is not None:
                    after=direct;row['barSource']='血条数字'
                elif review is not None and review<before and (after is None or after<4 or review<=1 or abs(review-after)<=5 and not burn.get(q)):
                    after=review;row['barSource']='场下精灵'
                else:row['barSource']='条长估计'
                if after!=None and after>=before:after=None
                if after and before-after>=5 and names[q]:
                    race=db['pets'][names[q]][1][0]
                    lo=(.9*(race*1.7+70)+100)*max(0,before-after-5)/100
                    hi=(1.2*((race+30)*1.7+70)+100)*(before-after+5)/100
                    # A partial number can survive several frames when the leading digit lies on a flash.
                    consistent=floating(data,t+.1,stop,1-s,lambda d:lo<=d*count<=hi)
                    if consistent and (not hit or hit[3]<3 or hit[1]*count<lo):hit=consistent
                if hit:
                    _,dmg,impact,frames,peak=hit;source='飘字'
                    # 抵抗等文字的尾笔可能粘连成 1。须有同位置多帧、更高分的末值和递增连击佐证。
                    if 110<=dmg<200:
                        tail=floating(data,max(t,impact-.2),min(stop,impact+1.1),1-s,lambda d:d==dmg%100)
                        if tail and tail[3]>=2 and tail[4]>peak+.06:
                            col=next(x for u,a,x,y,z,d in data['floats'] if u==tail[2] and a==1-s and int(d)==tail[1])
                            seq=defaultdict(set)
                            for u,a,x,y,z,d in data['floats']:
                                if a==1-s and max(t,impact-1.5)<=u<impact and z>=.73 and abs(x-col)<30 and 0<int(d)<tail[1]:
                                    seq[int(d)].add(u)
                            prev=sorted([d for d in seq if len(seq[d])>=2],key=lambda d:min(seq[d]))
                            if len(prev)>=2 and all(v==prev[0]*i for i,v in enumerate(prev,1)):
                                _,dmg,impact,frames,peak=tail
                                row['sequence']=prev+[dmg];row['guess']=True;source='连续飘字末值'
                    row['frames']=frames
                    if after is None and before<=10 and stop>=data['duration']-6 and obs[-1][0]<=impact+1 and dmg*count>before*6:
                        after=0;row['endEstimate']=True;row['barSource']='片尾推测'
                    if count>1:impact=max([u for u,a,x,y,z,d in data['floats'] if a==1-s and impact<=u<impact+1.2 and int(d)==dmg and z>.68] or [impact])
            else:
                # 优先使用招式发生后的首个飘字。回合末中毒和特性会在后面连续跳字。
                early=floating(data,t+.1,min(t+2.8,stop),0)
                first=next(((u,v) for u,i,v,_ in latest if i==q and t+.35<u<stop and v<current[q]),None)
                remaining=first[1] if first else own(t+2.7,stop,p=q)
                from_hit=False
                # Several distinct floating numbers before the first stable HUD value.
                # Subtract subsequent bursts only if the remainder itself was visible.
                if not early and first and first[0]>t+3:
                    clusters=[]
                    for u,side,x,y,z,d in data['floats']:
                        if side or z<.7 or len(d)<2 or not t+.1<u<first[0]:continue
                        if not clusters or u-clusters[-1][-1]>.45:clusters.append([])
                        clusters[-1].append(u)
                    ticks=[floating(data,c[0],c[-1]+.01,0) for c in clusters]
                    ticks=[a for a in ticks if a and a[3]>=3 and a[4]>.73]
                    if ticks:
                        total=current[q]-remaining-sum(a[1] for a in ticks)
                        early=floating(data,t+.1,min(t+3,ticks[0][2]),0,lambda d:d*count==total)
                        if early:
                            remaining=current[q]-total
                            partial=remaining
                            for a in ticks:
                                partial-=a[1]
                                add(a[2],q,health=partial,tick=a[1],source='后续扣血')
                        else:remaining=None
                if early and early[3]>=2 and early[4]>.7 and hp[q]:
                    predicted=max(0,current[q]-early[1]*count)
                    follows=[l for u,l,*_ in obs if early[2]+.25<=u<min(early[2]+2.1,stop)]
                    if any(abs(l/81-predicted/hp[q])<.025 for l in follows):
                        from_hit=remaining!=predicted
                        remaining=predicted;hit=early
                if not early and hit and hit[2]>t+2.8 and (not first or first[0]>t+3.7):hit=None
                if remaining!=None and hp[q] and remaining<current[q]:
                    after=round(100*remaining/hp[q],2)
                    if remaining>0:
                        loss=current[q]-remaining
                        if loss%count==0:
                            dmg=loss//count;source='血量差'
                            hit=floating(data,t+.1,stop,1-s,lambda d:d==dmg)
                            if not hit and ((first and first[0]>t+3.7) or triggered(t+3.5,p,1.8)):
                                row['guess']=True
                            if hit:
                                source='飘字' if from_hit else '飘字和血量差'
                                row['frames']=hit[3]
                        else:row['unread']='多段血量差'
                    if remaining==0 and hit:dmg=hit[1];source='飘字'
                    impact=hit[2] if hit else next((u for u,l,r,_,digit,_ in obs if t<u<stop and any(v==remaining for v,m in digit)),t+2.5)
                    current[q]=remaining
                elif hit:dmg=hit[1];impact=hit[2];source='飘字'
            if dmg:
                if s:
                    row['barSource']='生命读数'
                    if after is None:row['skipHP']=True
                row.update(target=q,damage=dmg,count=count,impact=impact,source=source)
                if after!=None and after<before:
                    row.update(before=before,after=after,skipHP=after<=1 or bool(s),tolerance=3.2 if before==100 else 5)
                    consumed[q]=impact
                    if not s:
                        current[q]=after
                        if row.get('barSource') in ('血条数字','场下精灵') and before==100:row['tolerance']=1
                        if after==1 and traits[q]=='不死鸟':
                            add(impact,q,status='不死鸟',layers=1)
                            add(impact,p,status='灼烧',layers=15)
                if row.get('frames',2)<2:row['guess']=True
                if not s and after is None:row['skipHP']=True
                if not s and hp[p]:
                    recoil=floating(data,t+.15,stop,s)
                    if recoil and own(t+2,stop,p)==current[p]-recoil[1]:
                        current[p]-=recoil[1];add(recoil[2],p,health=current[p],tick=recoil[1],source='额外扣血')
                guard=next((r.get('skill') for r in rows if r['p']==q and abs(r['t']-t)<1.5 and db['skills'].get(r.get('skill'),[''])[0]=='defense'),None)
                if guard:
                    rate=re.search(r'减伤(\d+)',db['skills'][guard][3])
                    if rate and int(rate[1])<100:row['reduction']=round(1-int(rate[1])/100,3)
                    else:row['guess']=True
                k=0 if kind=='physical' else 1
                if kind=='dual':
                    k=int(db['pets'][names[p]][1][2]>db['pets'][names[p]][1][1]);row['category']=k+1
                power=base or 0
                if sk=='筛管奔流' and pct(p)>80:power+=75
                if sk=='绵里藏针':
                    last=next((r for r in reversed(rows[:j]) if r['p']==p and r.get('skill')),None)
                    if not last or not attack(last):uses[p,sk]+=1
                    power+=20*uses[p,sk]
                if sk=='愿力冲击' and any(r['p']==q and abs(t-r['t'])<1.5 and db['skills'].get(r.get('skill'),[''])[0]=='status' for r in rows):power*=2.5
                if sk=='落雷':power+=40*(int(lead[s]==p)+sum(i==p and u<t for u,i in entries))
                if traits[p]=='顺风' and triggered(t,p):
                    power=int(power*1.5);row['trait']=traits[p]
                if not power:row['onlyHP']=True
                if any(r.get('skill')=='叠加态' and r['p'] in (q,p) for r in rows[:j]):row['guess']=True
                if power and (power!=base or buffs[p][k]!=1 or k==1 and weaken[q]):
                    row['amount']=round(power*buffs[p][k]*(1.25 if typ in db['pets'][names[p]][0] else 1)*mult(typ,q)*(1+weaken[q]/10 if k==1 else 1),4)
                if sk=='寒风吹':
                    weaken[q]+=5;add(impact,q,status='弱化',layers=weaken[q])
                if not s and sk=='绵里藏针':
                    readout=menu_value(t,p,q,sk,typ)
                    if readout:row['amount'],row['powerAt']=readout
            else:
                row['unread']='未确认伤害'
                if after is not None:
                    u=impact or next((u for u,v in data.get('pct',[]) if t<=u<stop and v==after),t+2.5)
                    add(u,q,percent=after,source=row.get('barSource','条长估计'))
                    current[q]=after;consumed[q]=u
        if traits[p]=='灵魂灼伤' and meta and meta[1]=='火' and triggered(t+2,p,2.5):
            freeze[q]+=2
            add(row.get('impact',t+2),q,status='冻结',layers=freeze[q])
        # White floating numbers after end of round can occur after switching out our pet.
        if burn.get(q) and current[q]>0 and (attack(row) or sk in ('焚烧烙印','引燃')):
            start=row.get('impact',t)+1.25 if attack(row) else t+.5
            end=min(t+16,leave(t,q),next((r['t'] for r in rows[j+1:] if r['p']//6==s and attack(r)),data['duration']))
            tick=floating(data,start,end,1-s,single=True)
            if tick and tick[3]>=3 and tick[4]>.71 and tick[2] not in seen:
                seen.add(tick[2]);_,v,u,*_=tick
                n=burn[q];burn[q]//=2
                post=enemy(u+1.4,min(u+5,end),q) if not s else None
                if post!=None and 'before' in row and row.get('damage') and u-row['impact']<3.4:
                    # Another red/white tick arrived while the previous animation was still covering the bar.
                    mids=[r[2] for r in obs if row['impact']+1.4<r[0]<u and post<100*r[2]/81<row['before']-2]
                    if mids:row['after']=current[q]=round(mode(mids)*100/81,1)
                    else:row['skipHP']=True;current[q]=row['before']
                if post!=None and post<current[q]:
                    prev=current[q];current[q]=post
                    extra_row=dict(t=u,p=q,tick=v,percent=post,status='灼烧',layers=burn[q],source='持续扣血',prior=prev)
                    if abs(n-(prev-post))<=4:extra_row['fraction']=n/100
                    else:extra_row['barLoss']=v
                    extra.append(extra_row)
    refresh(rows[-1]['t'] if rows else 0,data['duration'])
    energy=[10]*6
    last=lead[0]
    for t,_,_,_,_,values in obs:
        i=active(t,0)
        if last!=i and traits[last]=='快充':energy[last]=10
        last=i
        if len(values)!=2 or values[0]!=values[1] or not re.fullmatch('10|[0-9]',values[0]):continue
        num=int(values[0])
        if num!=energy[i]:add(t,i,energy=num);energy[i]=num
    # 没有读到完整印记时，通过同一只精灵连续的灼烧飘字与血条一起确认层数，避免误判为直伤。
    for cast in rows:
        if cast.get('skill')!='焚烧烙印' or cast['p']>=6:continue
        start=cast['t'];target=active(start,1);end=leave(start,target)
        if any(r['p']==target and r.get('status')=='灼烧' and start<=r['t']<end for r in extra):continue
        race=db['pets'][names[target]][1][0]
        values={(((17*(race+iv)+5)//10+70)*sign+5)//10+100 for iv in (0,30) for sign in (9,10,12)}
        before=next((v for u,v in reversed(data.get('pct',[])) if start-6<u<start and active(u,1)==target),None)
        if before is None:continue
        initial=floating(data,start+.3,min(start+6,end),1)
        if not initial or initial[3]<3:continue
        post=next((v for u,v in data.get('pct',[]) if initial[2]<u<min(end,initial[2]+8) and v<before),None)
        if post is None:continue
        options={(h,n) for h in values for n in range(5,101,5) if h*n//100==initial[1] and abs(before-post-n)<=2}
        if len(options)!=1:continue
        h,n=options.pop();seq=[(initial,n)]
        while n>=2:
            n//=2
            hit=floating(data,seq[-1][0][2]+1.5,end,1,lambda d:d==h*n//100,True)
            if not hit or hit[3]<3 or hit[4]<.73:break
            seq.append((hit,n))
        if len(seq)<2:continue
        add(start,target,status='灼烧',layers=seq[0][1],source='连续扣血推断')
        for (score,dmg,t,frames,peak),layers in seq:
            direct=next((v for u,v in data.get('pct',[]) if t+.8<=u<min(end,t+8) and v<before),None)
            if direct is None:break
            attack_row=next((r for r in rows if r.get('target')==target and 0<t-r['impact']<1.5 and r.get('after')==direct),None)
            if attack_row:
                attack_row.update(after=round(before-100*attack_row['damage']*attack_row['count']/h,1),skipHP=True,barSource='扣除持续伤害估计')
            elif abs((before-direct)-layers)>2:break
            add(t,target,tick=dmg,percent=direct,status='灼烧',layers=layers//2,fraction=layers/100,source='血条数字')
            extra[:]=[r for r in extra if not(r['p']==target and r.get('percent')==direct and t<r['t']<t+8 and not r.get('tick'))]
            before=direct
    # 多次命中同一目标时，只在可连续追踪且未见异常扣血时合并掉血。
    for target in range(6,12):
        total=0;last=None
        for r in [a for a in rows if a.get('target')==target]:
            if r.get('guess') or r.get('skipHP') or not r.get('after') or (last is not None and r['before']!=last):break
            total+=r['damage']*r['count']
            if last is not None and not any(e['p']==target and e.get('tick') and e['t']<=r['impact'] for e in extra):
                r['cumulative']=total
            last=r['after']
    for t,i,value in bench:
        if value<100:
            line=dict(t=t,p=i,percent=value,source='场下精灵')
            attacks=[r for r in rows if r.get('target')==i and r['t']<=t]
            ticks=[r for r in extra if r['t']<=t and r['p']==i and r.get('tick')]
            if value>1 and not any(r.get('guess') or r.get('skipHP') or not r.get('after') for r in attacks) and attacks and abs(attacks[-1]['after']-value)<=3:
                total=sum(r['damage']*r['count'] for r in attacks)+sum(r['tick'] for r in ticks)
                if total:line['barLoss']=total;line['prior']=100
            add(t,i,**{k:v for k,v in line.items() if k not in ('t','p')})
    # 已在原时刻保留了场下读数，去掉与同次命中重复的记录。
    return dict(names=names,hp=hp,lead=lead,intro=intro,rows=sorted(rows+extra,key=lambda r:r['t']),source='game-ui')
