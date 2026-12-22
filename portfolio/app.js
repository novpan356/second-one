'use strict';
const profile=window.PORTFOLIO;
// Read the original studio's AIGC assignments until the owner chooses a specific collection.
const legacyAI=new Set(profile.caseCategories?.find(c=>c.id==='aigc')?.projects.map(p=>p.projectId));
const inAI=p=>p.kind==='video' && (p.showcase ? p.showcase==='ai' : legacyAI.has(p.id));
const films=profile.projects.filter(p=>inAI(p)&&p.video&&!p.demo&&p.video!==profile.demoVideo);
const projects=profile.projects.filter(p=>!inAI(p)&&(p.kind!=='video'||p.video));
function localBlob(value){
 if(typeof value!=='string'||!value.startsWith('data:'))return value;
 const comma=value.indexOf(','),meta=value.slice(5,comma),bytes=atob(value.slice(comma+1));
 const data=new Uint8Array(bytes.length);for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i);
 return URL.createObjectURL(new Blob([data],{type:meta.split(';')[0]}));
}
for(const key of ['aboutImage','cameraImage'])if(profile[key])profile[key]=localBlob(profile[key]);
profile.atlas=localBlob(profile.atlas);profile.demoVideo=localBlob(profile.demoVideo);
for(const p of [...projects,...films]){if(p.cover)p.cover=localBlob(p.cover);if(p.preview)p.preview=localBlob(p.preview);if(p.video)p.video=localBlob(p.video);}
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const $=s=>document.querySelector(s), escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const copy=(key,fallback)=>window.PortfolioContent?.get(profile,key,fallback)??fallback;
const type=p=>p.kind==='video'?copy('filterVideo','影像'):copy('filterImage','摄影');
const find=id=>projects.find(p=>p.id===id);
function cover(p,extra='',full=false){
 if(!p)return '<span class="cover" aria-hidden="true"></span>';
 const label=escapeHTML(p.title+' · '+type(p));
 if(!full&&p.preview)return `<span class="cover ${extra}"><img src="${escapeHTML(p.preview)}" alt="${label}" decoding="async" loading="${extra==='gallery'?'eager':'lazy'}" fetchpriority="low" draggable="false"></span>`;
 if(p.cover)return `<span class="cover ${extra}"${full&&p.preview?' style="background-image:url('+escapeHTML(p.preview)+');background-size:cover;background-position:center"':''}><img src="${escapeHTML(p.cover)}" alt="${label}" decoding="async" loading="${full?'eager':'lazy'}" draggable="false"></span>`;
 if(!p.cell)return '<span class="cover"></span>';const [x,y]=p.cell;
 return `<span class="cover ${extra}"><svg viewBox="${x} ${y} 1 1" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label}"><image href="${escapeHTML(profile.atlas)}" x="0" y="0" width="3" height="2" preserveAspectRatio="none"/></svg></span>`;
}
let filter='all',view='grid',query='',currentProject=null,modalSource=null,viewerScroll=0,zoomed=false,sharedAnimation=null,closing=false;
const stage=$('#gallery-stage'),world=$('#gallery-world');
let entranceProgress=document.documentElement.classList.contains('intro-pending')?0:1;
window.addEventListener('portfolio-enter-progress',e=>{entranceProgress=e.detail;requestFrame();});
let drift=.075,driftTarget=.075,hoveredCard=-1,focusedCard=-1;
let offset=innerWidth<=650?0:.5,target=offset,velocity=0,dragging=false,hovering=false,focused=false,userPaused=false,dragDistance=0,lastPointer=0,ignoreClickUntil=0;
let vw=innerWidth,vh=innerHeight,heroH=0,storyH=0,archiveTop=0,galleryTop=0,scrollPos=scrollY,lastTime=performance.now(),frame=null,documentVisible=true,galleryInteractive=true;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>t*t*(3-2*t);
const galleryProjects=[...projects,...projects];
world.innerHTML=false?galleryProjects.map((p,i)=>`<button class="gallery-card" data-project="${p.id}" data-gallery-index="${i}" aria-label="查看${escapeHTML(type(p))}：${escapeHTML(p.title)}">${cover(p,'gallery')}<span class="gallery-badge"><span>${p.kind==='video'?'▷':'↗'}</span><b>${escapeHTML(p.english)}</b></span></button>`).join(''):'';
const cards=[...world.children],hoverStates=cards.map(()=>({rx:0,ry:0,tx:0,ty:0,lift:0,scale:1}));
function measure(){vw=innerWidth;vh=innerHeight;heroH=$('.hero').offsetHeight;galleryTop=$('.hero').getBoundingClientRect().top+scrollY;storyH=$('.story-track').offsetHeight;archiveTop=$('#archive').offsetTop;requestFrame();}
function draw(now){
 frame=null;if(!documentVisible||document.documentElement.classList.contains("editorial-redesign"))return;
 const dt=Math.min((now-lastTime)/1000||.016,.08);lastTime=now;
 const galleryScroll=scrollPos-galleryTop,introScale=profile.character?.scrollScale||1,revealDistance=vh*.88*introScale,galleryReveal=galleryTop>0?smooth(clamp((galleryScroll+revealDistance)/revealDistance,0,1)):1;
 const mobile=vw<=650,begin=heroH*.4,progress=smooth(clamp((galleryScroll-begin)/(heroH*1.04),0,1)),expand=smooth(clamp((galleryScroll-heroH*1.45)/(heroH*.85),0,1));
 const finish=heroH+storyH,exit=clamp((galleryScroll-(finish-vh*.85))/(vh*.7),0,1);
 const inGallery=galleryScroll> -vh*.9*introScale&&galleryScroll<finish-vh*.1;galleryInteractive=progress<.8&&galleryReveal>.95;
 const paused=!inGallery||galleryReveal<.95||entranceProgress<1||userPaused||hovering||focused||dragging||!!currentProject||reduced.matches||progress>.03;
 drift=lerp(drift,driftTarget,Math.min(1,dt*3));if(!paused)target+=dt*drift;
 if(!dragging&&!reduced.matches){target+=velocity*dt;velocity*=Math.exp(-5*dt);}
 offset=reduced.matches?target:lerp(offset,target,Math.min(1,dt*9));
 if(galleryProjects.length&&Math.abs(target)>10000){const k=Math.floor(target/galleryProjects.length)*galleryProjects.length;target-=k;offset-=k;}
 stage.style.visibility=inGallery?'visible':'hidden';stage.style.opacity=String((1-exit)*entranceProgress*galleryReveal*(1-smooth(clamp((scrollPos+vh-archiveTop)/(vh*.6),0,1))));stage.inert=!inGallery||entranceProgress<1||galleryReveal<.95;
 const radius=mobile?vw*.85+230:Math.max(760,vw*.66),arcWidth=mobile?188:252.5,arcHeight=arcWidth*1.37,baseZ=mobile?-360:-430,step=mobile?.46:.24;
 let hoverAnimating=false;const floating=entranceProgress===1&&!userPaused&&!reduced.matches&&inGallery&&!currentProject&&progress<.8;
 for(const [i,card]of cards.entries()){
  const repeated=mobile&&i>=projects.length;card.setAttribute('aria-hidden',String(repeated));if(repeated){card.style.visibility='hidden';card.style.opacity='0';card.style.pointerEvents='none';card.tabIndex=-1;continue;}
  const total=mobile?projects.length:galleryProjects.length;
  const relative=((i-offset+total*100+total/2)%total)-total/2;
  const angle=relative*step,arcX=vw/2+Math.sin(angle)*radius,arcY=vh*(mobile?.59:.61)+(1-Math.cos(angle))*12,arcZ=baseZ+radius*(1-Math.cos(angle));
  const stackW=mobile?192:270,stackH=stackW*1.3,stackX=vw*(mobile?.56:.67)-i*(mobile?8:12),stackY=vh*(mobile?.68:.52)+Math.sin(i*.7)*8,stackZ=45-i*24;
  let width=lerp(arcWidth,stackW,progress),height=lerp(arcHeight,stackH,progress),x=lerp(arcX,stackX,progress),y=lerp(arcY,stackY,progress),z=lerp(arcZ,stackZ,progress);
  let ry=lerp(-angle*180/Math.PI,0,progress),rz=lerp(0,6-i*3,progress);
  if(expand>0){const w=mobile?vw*.77:Math.min(vw*.38,530),h=mobile?vw*.77:Math.min(vh*.64,560);width=lerp(width,i===0?w:stackW*.85,expand);height=lerp(height,i===0?h:stackH*.85,expand);x=lerp(x,vw*(mobile?.53:.68)-i*7,expand);y=lerp(y,vh*(mobile?.68:.52),expand);z=lerp(z,i===0?0:-160-i*10,expand);ry=lerp(ry,0,expand);rz=lerp(rz,0,expand);}
  const h=hoverStates[i],over=galleryInteractive&&(hoveredCard===i||focusedCard===i),ease=reduced.matches?1:Math.min(1,dt*10),desiredLift=over&&!reduced.matches?17:0,desiredScale=over&&!reduced.matches?1.065:1;
  h.lift=lerp(h.lift,desiredLift,ease);h.scale=lerp(h.scale,desiredScale,ease);h.rx=lerp(h.rx,over&&!reduced.matches?h.tx:0,ease);h.ry=lerp(h.ry,over&&!reduced.matches?h.ty:0,ease);
  if(Math.abs(h.lift-desiredLift)>.02||Math.abs(h.scale-desiredScale)>.001||Math.abs(h.rx-(over&&!reduced.matches?h.tx:0))>.02||Math.abs(h.ry-(over&&!reduced.matches?h.ty:0))>.02)hoverAnimating=true;
  const bob=floating&&!over?Math.sin(now*.00072+i*1.71)*5.5*(1-progress):0;
  const cardReveal=entranceProgress*smooth(clamp(galleryReveal*1.5-(i%projects.length)*.055,0,1));if(cardReveal<1){const side=relative<0?-1:1;x=lerp(vw/2+side*vw*.7,x,cardReveal);y=lerp(vh*1.04,y,cardReveal);z=lerp(-850,z,cardReveal);ry-=side*40*(1-cardReveal);rz+=side*12*(1-cardReveal);}
  card.style.width=width+'px';card.style.height=height+'px';card.style.transform=`translate3d(${x-width/2}px,${y-height/2-h.lift+bob}px,${z+h.lift*2}px) rotateX(${h.rx}deg) rotateY(${ry+h.ry}deg) rotateZ(${rz}deg) scale(${h.scale})`;card.classList.toggle('is-hovered',over);
  const arcAlpha=mobile?1-smooth(clamp((Math.abs(relative)-1)/.45,0,1)):1;const alpha=(i===0?1:1-expand)*lerp(arcAlpha,1,progress)*cardReveal;card.style.opacity=String(alpha);card.style.visibility=alpha<.01?'hidden':'visible';card.setAttribute('aria-hidden',String(alpha<.05));card.style.pointerEvents=alpha<.05||!inGallery||exit>.5?'none':'auto';card.tabIndex=alpha<.05||!inGallery||exit>.5?-1:0;card.style.cursor=galleryInteractive?'grab':'pointer';
 }
 const introFade=1-clamp(galleryScroll/(heroH*.45),0,1);$('.hero-heading').style.opacity=introFade;$('.hero-heading').style.transform=`translateY(${-Math.min(Math.max(0,galleryScroll)*.13,50)}px)`;
 const header=document.querySelector('body>header');const navReveal=entranceProgress*galleryReveal*(1-clamp((galleryScroll-heroH*.55)/(heroH*.45),0,1));header.style.opacity=String(navReveal);header.style.transform=`translateY(${(1-navReveal)*-28}px)`;header.inert=navReveal<.8;
 const first=$('.story-first'),second=$('.story-second'),firstOn=expand<.42;
 first.style.opacity=String(1-smooth(clamp((expand-.1)/.5,0,1)));first.style.transform=`translateY(${-expand*30}px)`;first.inert=!firstOn;first.setAttribute('aria-hidden',String(!firstOn));
 second.style.opacity=String(smooth(clamp((expand-.25)/.5,0,1)));second.style.transform=`translateY(${(1-expand)*25}px)`;second.inert=firstOn;second.setAttribute('aria-hidden',String(firstOn));second.style.pointerEvents=firstOn?'none':'auto';
 const active=projects.length?((Math.round(offset)%projects.length)+projects.length)%projects.length:-1;$('#gallery-index').textContent=String(active+1).padStart(2,'0')+' / '+String(projects.length).padStart(2,'0');
 if(floating||hoverAnimating||(!reduced.matches&&inGallery&&!paused)||Math.abs(offset-target)>.001||(!reduced.matches&&Math.abs(velocity)>.001))requestFrame();
}
function requestFrame(){if(!frame&&documentVisible)frame=requestAnimationFrame(draw);}
window.addEventListener('scroll',()=>{scrollPos=scrollY;requestFrame();},{passive:true});window.addEventListener('resize',measure);window.addEventListener('load',measure);
for(const [index,card] of cards.entries()){
 let touchStart=null;
 card.addEventListener('pointerdown',e=>{if(!galleryInteractive)return;if(e.pointerType==='touch'){touchStart={x:e.clientX,y:e.clientY};dragDistance=0;lastPointer=e.clientX;velocity=0;return;}dragging=true;dragDistance=0;lastPointer=e.clientX;velocity=0;card.setPointerCapture(e.pointerId);requestFrame();});
 card.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&touchStart&&!dragging){const dx=e.clientX-touchStart.x,dy=e.clientY-touchStart.y;if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>7){touchStart=null;return;}if(Math.abs(dx)<9)return;dragging=true;card.setPointerCapture(e.pointerId);}if(e.pointerType==='touch'&&!dragging)return;if(!dragging){const r=card.getBoundingClientRect(),h=hoverStates[index];h.tx=clamp((.5-(e.clientY-r.top)/r.height)*11,-6,6);h.ty=clamp(((e.clientX-r.left)/r.width-.5)*13,-7,7);card.style.setProperty('--glint-x',((e.clientX-r.left)/r.width*100)+'%');requestFrame();return;}const dx=e.clientX-lastPointer;dragDistance+=Math.abs(dx);target-=dx/(vw<=650?125:170);velocity=-dx*.18;lastPointer=e.clientX;requestFrame();});
 const end=()=>{touchStart=null;if(dragging&&dragDistance>6)ignoreClickUntil=performance.now()+250;dragging=false;requestFrame();};
 card.addEventListener('pointerup',end);card.addEventListener('pointercancel',end);
 card.addEventListener('mouseenter',()=>{hovering=true;hoveredCard=index;requestFrame();});card.addEventListener('mouseleave',()=>{hovering=false;hoveredCard=-1;requestFrame();});
 card.addEventListener('keydown',e=>{if(!galleryInteractive)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();target+=e.key==='ArrowRight'?1:-1;requestFrame();}});
}
world.addEventListener('focusin',e=>{focused=true;focusedCard=Number(e.target.closest('[data-gallery-index]')?.dataset.galleryIndex??-1);requestFrame();});world.addEventListener('focusout',()=>{focused=false;focusedCard=-1;requestFrame();});
world.addEventListener('wheel',e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)&&e.cancelable){e.preventDefault();target+=e.deltaX/220;requestFrame();}},{passive:false});
$('#gallery-prev').addEventListener('click',()=>{target-=1;requestFrame();});$('#gallery-next').addEventListener('click',()=>{target+=1;requestFrame();});
$('#gallery-pause').addEventListener('click',()=>{userPaused=!userPaused;if(userPaused){velocity=0;target=offset;}$('#gallery-pause').setAttribute('aria-pressed',String(userPaused));$('#gallery-pause').setAttribute('aria-label',userPaused?'继续画廊自动转动':'暂停画廊自动转动');$('#gallery-pause').textContent=userPaused?'▷':'Ⅱ';requestFrame();});
reduced.addEventListener('change',()=>{velocity=0;requestFrame();});document.addEventListener('visibilitychange',()=>{documentVisible=!document.hidden;if(!documentVisible){cancelAnimationFrame(frame);frame=null;}else{lastTime=performance.now();requestFrame();}});
window.addEventListener('blur',()=>{dragging=false;velocity=0;});
window.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||scrollPos-galleryTop>heroH*.45||scrollPos<galleryTop-vh*.2||currentProject||e.target.closest('button,a,input,.gallery-card'))return;const x=e.clientX/vw-.5;driftTarget=Math.abs(x)<.06?(driftTarget<0?-.035:.035):clamp(x*.4,-.2,.2);requestFrame();},{passive:true});
const catalogue=[...projects,...films];
const prints={blue:'419dbe93',wind:'61f4d7ba',bloom:'de7b1989',space:'6a97ff16',wild:'fbfebb2c'};
const printSrc=p=>prints[p.id]&&p.video?.includes(prints[p.id])&&p.cover==='media/'+p.id+'-cover.png'?'stills/'+p.id+'.webp':p.preview||p.cover;
document.addEventListener('error',e=>{
 const el=e.target;
 if(el.tagName==='IMG'&&el.getAttribute('src')?.startsWith('stills/')){
  const p=find(el.getAttribute('src').split('/').pop().split('.')[0]);
  if(p)el.src=p.preview||p.cover;
 }
},true);
function groupOf(p){
 if(films.includes(p))return 'ai';
 if(p.kind==='image')return 'image';
 if(/^KSP/i.test(p.title))return 'product';
 if(/^Meta/i.test(p.title))return 'social';
 return 'video';
}
const groupLabels={all:copy('filterAll','全部').trim(),product:'产品卖点',social:'信息流',ai:'AI 影像',video:copy('filterVideo','影像'),image:copy('filterImage','摄影')};
const shortName=p=>p.title.replace(/^(?:KSP卖点视频\d*|Meta信息流)\s*[-—·]\s*(?:usmile\s*)?/i,'').replace(/^牙刷$/,p.english?.startsWith('Y20 PRO')?'Y20 PRO 牙刷':'牙刷').replace(/^(D50|C50)(牙刷|冲牙器)$/,'$1 $2')||p.title;
$('.filters').innerHTML=Object.entries(groupLabels).map(([id,label])=>{
 const length=id==='all'?catalogue.length:catalogue.filter(p=>groupOf(p)===id).length;
 return length?`<button data-filter="${id}" aria-pressed="false">${escapeHTML(label)}<sup>${length}</sup></button>`:'';
}).join('');

const filmStrip=document.createElement('section');
filmStrip.className='film-strip';
filmStrip.setAttribute('aria-label','AI 影像精选');
filmStrip.hidden=true;
$('#projects').before(filmStrip);

function matchesWork(p,extra=''){
 return (filter==='all'||groupOf(p)===filter)&&
  `${p.title} ${p.english} ${p.description} ${p.year} ${p.role} ${groupLabels[groupOf(p)]} ${shortName(p)} ${extra}`.toLowerCase().includes(query.toLowerCase());
}
function filtered(){return projects.filter(p=>matchesWork(p))}
function renderFilmStrip(){
 const matches=films.filter(p=>matchesWork(p,'AI 影像合集 AI Films AIGC'));
 filmStrip.hidden=!matches.length;
 if(!matches.length)return 0;
 const previews=matches.slice(0,2);
 const key=previews.map(p=>p.id).join(',');
 if(filmStrip.dataset.key!==key){
  filmStrip.dataset.key=key;
  filmStrip.classList.toggle('single-preview',previews.length===1);
  filmStrip.innerHTML=`
   <a class="strip-link" href="#ai-films" aria-haspopup="dialog" aria-label="进入 AI 影像合集，共 ${films.length} 部">
    <span class="gate-name">AI <em>Films</em></span>
    <span class="gate-count">AI 影像 <small>${String(films.length).padStart(2,'0')}</small></span>
    <span class="gate-action"><b>进入合集</b><span aria-hidden="true">↗</span></span>
   </a>
   <div class="gate-clips">${previews.map(p=>`<button class="strip-film" data-film-index="${films.indexOf(p)}" aria-haspopup="dialog" aria-label="播放 AI 影像 ${escapeHTML(p.english||p.title)} ${escapeHTML(p.duration)}">
    <img src="${escapeHTML(p.preview||p.cover)}" alt="" decoding="async" draggable="false">
    <span class="strip-meta"><i aria-hidden="true"></i><strong>${escapeHTML(p.english||p.title)}</strong><small>${escapeHTML(p.duration)}</small></span>
   </button>`).join('')}</div>`;
 }
 return matches.length;
}
function renderProjects(){
 const list=filtered(),shown=list.length+renderFilmStrip(),holder=$('#projects');holder.className='project-grid'+(view==='list'?' list-view':'');
 holder.innerHTML=list.map((p,i)=>{
  const video=p.kind==='video',label=groupLabels[groupOf(p)],title=shortName(p);
  return `<article class="project-card" data-plate="${escapeHTML(p.id)}">
   <button class="project-image-button" data-project="${escapeHTML(p.id)}" data-grid-project="${escapeHTML(p.id)}" aria-label="${video?'播放':'查看'} ${escapeHTML(p.title)}">
    <div class="project-thumb">${p.preview||p.cover?`<span class="cover"><img src="${escapeHTML(printSrc(p))}" alt="${escapeHTML(title)}" loading="lazy" decoding="async"></span>`:cover(p)}
     <span class="plate-index">${String(projects.indexOf(p)+1).padStart(2,'0')}</span>
     ${video?`<span class="media-badge"><i></i>${escapeHTML(p.duration||'播放')}</span>`:''}
    </div>
   </button>
   <div class="project-caption">
    <div class="project-category"><span>${escapeHTML(label)}</span><time>${escapeHTML(p.year)}</time></div>
    <h3><a href="#project-${p.id}" data-project="${p.id}" aria-label="查看详情 ${escapeHTML(p.title)}">${escapeHTML(title)}<span aria-hidden="true">↗</span></a></h3>
    <p class="project-subtitle">${escapeHTML(p.english?.trim().replaceAll('_',' ')||p.role)}</p>
    ${p.description?`<p class="project-summary">${escapeHTML(p.description)}</p>`:''}
   </div>
  </article>`;
 }).join('');
 $('#empty').hidden=shown>0;$('#shown-count').textContent=String(shown).padStart(2,'0')+' '+copy('selectedSuffix','SELECTED PROJECTS');$('#result-status').textContent=`显示 ${shown} 件作品`;
 document.querySelectorAll('[data-filter]').forEach(b=>{const active=b.dataset.filter===filter;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
}
function announce(text){$('#announcement').textContent=text;}
let activeThemeLayer=0,themeGeneration=0;
function applyTheme(theme){
 const layers=[...document.querySelectorAll('#detail-background .theme-layer')];activeThemeLayer=1-activeThemeLayer;const next=layers[activeThemeLayer],old=layers[1-activeThemeLayer];next.style.background=theme.background;next.classList.add('active');old.classList.remove('active');
 $('#ambient-background').style.background=theme.background;if(currentProject&&!closing)$('#ambient-background').classList.add('visible');
 $('#project-dialog').dataset.palette=theme.dominant.join(',');$('#project-dialog').dataset.paletteSource=theme.source;
}
async function updateProjectTheme(p){
 const generation=++themeGeneration;applyTheme(PortfolioColor.theme(PortfolioColor.fallback(p),'configured-fallback'));
 const theme=await PortfolioColor.project(p,profile);if(generation===themeGeneration&&currentProject?.id===p.id&&!closing)applyTheme(theme);
}
// Measure the actual italic text so every project subtitle fits on one line.
function fitDetailEnglish(){
 const el=$('#detail-english');
 if(!el.getClientRects().length||!el.textContent)return;
 el.style.removeProperty('font-size');
 const size=parseFloat(getComputedStyle(el).fontSize),available=el.clientWidth-6;
 if(available<=0)return;
 const range=document.createRange();range.selectNodeContents(el);
 const width=range.getBoundingClientRect().width;
 if(width>available)el.style.fontSize=(Math.floor(size*available/width*100)/100)+'px';
}
let detailCopyWidth=0;
new ResizeObserver(entries=>{
 const width=entries[0].contentRect.width;
 if(width!==detailCopyWidth){detailCopyWidth=width;fitDetailEnglish();}
}).observe($('.detail-copy'));
document.fonts.ready.then(fitDetailEnglish);
let detailList=[];
function fillDetail(p){
 const vertical=/^(?:wild|space)$/.test(p.id);
 const detail=$('#project-dialog');
 detail.classList.toggle('portrait-work',vertical);
 const preview=document.querySelector(`[data-grid-project="${p.id}"] img`);
 const orient=()=>{if(preview?.naturalWidth&&currentProject===p)detail.classList.toggle('portrait-work',preview.naturalHeight>preview.naturalWidth)};
 if(preview&&!preview.complete)preview.addEventListener('load',orient,{once:true});

 currentProject=p;zoomed=false;$('#zoom-image').setAttribute('aria-pressed','false');$('#zoom-image').textContent=copy('zoomIn','放大图片 ＋');$('#zoom-image').hidden=p.kind==='video';
 $('#detail-number').textContent=String(detailList.indexOf(p)+1).padStart(2,'0')+' / '+String(detailList.length).padStart(2,'0');$('.detail-nav').hidden=detailList.length<2;orient();$('#detail-type').textContent=groupLabels[groupOf(p)]+' / '+copy('detailSelected','SELECTED PROJECT');$('#detail-title').textContent=shortName(p);$('#detail-english').textContent=(p.english||'').replaceAll('_',' ');$('#detail-description').textContent=p.description;fitDetailEnglish();
 $('#detail-meta').innerHTML=`<dt>${escapeHTML(copy('metaYear','年份'))}</dt><dd>${escapeHTML(p.year)}</dd><dt>${escapeHTML(copy('metaCategory','类别'))}</dt><dd>${escapeHTML(groupLabels[groupOf(p)])}</dd><dt>${escapeHTML(copy('metaRole','参与角色'))}</dt><dd>${escapeHTML(p.role)}</dd>`;$('#detail-note').textContent=p.note||'';
 updateProjectTheme(p);const visual=$('#detail-visual');visual.classList.remove('zoomed');visual.innerHTML=cover(p,'',true)+(p.kind==='video'?'<button class="video-play" aria-label="播放短片"><span>▷</span><small>'+escapeHTML(copy('playVideo','播放短片'))+'</small></button>':'');
 $('#detail-caption').textContent=p.kind==='video'?copy('filmCaption','FILM')+' / '+(p.duration||'VIDEO'):copy('photoCaption','PHOTOGRAPH')+' / '+p.year;
}
async function animateShared(p,source,opening=true){
 if(reduced.matches)return;
 const targetVisual=$('#detail-visual'),from=source?.getBoundingClientRect(),to=targetVisual.getBoundingClientRect();if(source?.matches('.feature-play')||!from||from.width<5||from.bottom<0||from.top>innerHeight)return;
 const clone=document.createElement('div');clone.className='shared-cover';clone.innerHTML=cover(p);clone.style.width=to.width+'px';clone.style.height=to.height+'px';$('#project-dialog').append(clone);targetVisual.style.opacity='0';
 const a={transform:`translate(${from.left}px,${from.top}px) scale(${from.width/to.width},${from.height/to.height})`,borderRadius:'5px'},b={transform:`translate(${to.left}px,${to.top}px) scale(1,1)`,borderRadius:'4px'};
 sharedAnimation=clone.animate(opening?[a,b]:[b,a],{duration:opening?650:420,easing:opening?'cubic-bezier(.18,.72,.15,1)':'cubic-bezier(.4,0,.7,.2)',fill:'both'});
 try{await sharedAnimation.finished;}catch{}clone.remove();targetVisual.style.opacity='';sharedAnimation=null;
}
async function openProject(p,trigger){
 if(!p||currentProject||performance.now()<ignoreClickUntil)return;
 detailList=trigger?.closest('#projects')?filtered():trigger?.matches('.feature-play')?[...projects].sort((a,b)=>Number(b.id==='blue')-Number(a.id==='blue')):projects;
 const clicked=trigger?.closest('.project-card')?.querySelector('.project-image-button')||trigger;
 viewerScroll=scrollY;target=offset;velocity=0;dragging=false;modalSource=clicked?.querySelector('.project-thumb,.cover')||clicked;fillDetail(p);const dialog=$('#project-dialog');dialog.classList.remove('is-closing','theme-visible');dialog.showModal();document.body.classList.remove('viewer-closing');document.body.classList.add('viewer-open');fitDetailEnglish();requestAnimationFrame(()=>dialog.classList.add('theme-visible'));dialog.scrollTop=0;requestFrame();
 if(!reduced.matches)$('.detail-copy').animate([{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'none'}],{duration:650,easing:'ease-out'});
 if(trigger?.matches('.project-image-button,.feature-play')&&p.kind==='video'){
  playVideo();
  if(!reduced.matches)$('#detail-visual').animate([{opacity:0,transform:'scale(.98)'},{opacity:1,transform:'none'}],{duration:430,easing:'ease-out'});
 }else await animateShared(p,modalSource,true);
 if(currentProject===p&&!closing)$('#close-project').focus({preventScroll:true});
}
async function closeProject(){
 if(!currentProject||closing)return;closing=true;document.body.classList.add('viewer-closing');$('#project-dialog').classList.add('is-closing');$('#project-dialog').classList.remove('theme-visible');$('#ambient-background').classList.remove('visible');sharedAnimation?.cancel();const p=currentProject;const video=$('#detail-visual video');video?.pause();
 const source=modalSource;await animateShared(p,source,false);$('#project-dialog').close();closing=false;
}
$('#project-dialog').addEventListener('close',()=>{sharedAnimation?.cancel();$('#detail-visual video')?.pause();$('#detail-visual').innerHTML='';currentProject=null;document.body.classList.remove('viewer-open','viewer-closing');$('#project-dialog').classList.remove('is-closing','theme-visible');$('#ambient-background').classList.remove('visible');window.scrollTo({top:viewerScroll,behavior:'instant'});scrollPos=viewerScroll;requestFrame();if(modalSource?.isConnected)modalSource.closest('button,a')?.focus({preventScroll:true});});
$('#project-dialog').addEventListener('cancel',e=>{e.preventDefault();closeProject();});$('#close-project').addEventListener('click',closeProject);$('#detail-home').addEventListener('click',e=>{e.preventDefault();closeProject();});
function cycleProject(step){if(!currentProject||closing||detailList.length<2)return;sharedAnimation?.cancel();const playing=$('#detail-visual video');playing?.pause();const list=detailList;let index=list.findIndex(p=>p.id===currentProject.id);const next=list[(index+step+list.length)%list.length];fillDetail(next);$('#project-dialog').scrollTop=0;
 if(playing&&next.kind==='video')playVideo();
 modalSource=document.querySelector(`[data-grid-project="${next.id}"] .project-thumb`);if(!reduced.matches)$('#detail-visual').animate([{opacity:.1,transform:`translateX(${step*15}px)`},{opacity:1,transform:'none'}],{duration:400,easing:'ease-out'});announce(next.title);}
$('#previous-project').addEventListener('click',()=>cycleProject(-1));$('#next-project').addEventListener('click',()=>cycleProject(1));
$('#zoom-image').addEventListener('click',()=>{if(!currentProject||currentProject.kind!=='image')return;zoomed=!zoomed;$('#detail-visual').classList.toggle('zoomed',zoomed);$('#zoom-image').setAttribute('aria-pressed',String(zoomed));$('#zoom-image').textContent=zoomed?copy('zoomOut','还原图片 －'):copy('zoomIn','放大图片 ＋');if(!zoomed)$('#detail-visual .cover').style.transformOrigin='50% 50%';});
$('#detail-visual').addEventListener('pointermove',e=>{if(!zoomed)return;const r=e.currentTarget.getBoundingClientRect();const image=$('#detail-visual .cover');image.style.transformOrigin=`${clamp((e.clientX-r.left)/r.width*100,0,100)}% ${clamp((e.clientY-r.top)/r.height*100,0,100)}%`;});
async function playVideo(){if(!currentProject||currentProject.kind!=='video')return;const holder=$('#detail-visual');holder.innerHTML='<video controls controlslist="nodownload" playsinline preload="metadata" aria-label="作品视频播放器"></video>';const video=holder.querySelector('video');video.addEventListener('contextmenu',e=>e.preventDefault());video.poster=currentProject.preview||currentProject.cover||'';video.onloadedmetadata=()=>{if(holder.contains(video))$('#project-dialog').classList.toggle('portrait-work',video.videoHeight>video.videoWidth)};
 video.src=currentProject.video||profile.demoVideo;video.addEventListener('error',()=>{if(holder.querySelector('video')!==video)return;holder.innerHTML='<div class="media-error"><span>'+escapeHTML(copy('videoError','这段视频暂时无法播放。'))+'</span><button class="retry-video">'+escapeHTML(copy('videoRetry','重新加载 ↗'))+'</button></div>';});try{await video.play();}catch{if(video.error)return;video.setAttribute('controls','');}}
function showContact(){const email=profile.email?.trim();$('#contact-description').textContent=email?copy('contactDescription','摄影、短片，或一个还没有成形的想法。期待听到你的故事。'):copy('contactPrivate','感谢你的关注。联系方式暂未公开。');$('#contact-email').textContent=email||'';if(email)$('#contact-email').href='mailto:'+email;else $('#contact-email').removeAttribute('href');$('#copy-email').hidden=!email;$('#contact-dialog').showModal();}
$('#copy-email').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(profile.email);$('#copy-email').textContent=copy('emailCopied','已复制 ✓');announce('邮箱已复制');}catch{$('#copy-email').textContent=copy('emailCopyFailed','请选中邮箱手动复制');}});
document.addEventListener('click',e=>{const b=e.target.closest('button,a');if(!b)return;if(b.dataset.project){e.preventDefault();openProject(find(b.dataset.project),b);}else if(b.hasAttribute('data-filter')){filter=b.dataset.filter;renderProjects();}else if(b.hasAttribute('data-view')){view=b.dataset.view;renderProjects();}else if(b.hasAttribute('data-contact'))showContact();else if(b.hasAttribute('data-close-contact'))$('#contact-dialog').close();else if(b.matches('.video-play,.retry-video'))playVideo();});
document.addEventListener('keydown',e=>{if(!currentProject||e.target.matches('input,textarea,video'))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();cycleProject(e.key==='ArrowRight'?1:-1);}});
$('#search').addEventListener('input',e=>{query=e.target.value.trim().slice(0,100);renderProjects();});$('#clear-search').addEventListener('click',()=>{filter='all';query='';$('#search').value='';renderProjects();});
$('#contact-dialog').addEventListener('click',e=>{if(e.target!==e.currentTarget)return;const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();});
for(const brand of document.querySelectorAll('.brand')){const node=[...brand.childNodes].find(n=>n.nodeType===Node.TEXT_NODE);if(node)node.nodeValue=profile.name;}
$('.hero-heading .eyebrow').textContent='PHOTOGRAPHY / FILM / VISUAL STORIES';$('#hero-name').textContent=profile.name;$('.about-signature>span').textContent=profile.name;$('.about-signature small').textContent=profile.role;if($('#footer-name'))$('#footer-name').textContent=profile.name;document.title=profile.name+' — '+copy('pageTitle','摄影与影像作品集');
$('#bio').textContent=profile.bio||profile.introText2||profile.introFocus;
$('#year').textContent=new Date().getFullYear();
const portrait=profile.aboutImage||profile.portraitImage||profile.character?.poster;
$('#about-image').innerHTML=portrait?`<span class="cover"><img src="${escapeHTML(portrait)}" alt="${escapeHTML(profile.name)}" loading="lazy"></span>`:cover(projects.find(p=>p.kind==='image')||projects[0]);
if(!profile.aboutImage&&portrait)$('#about-image').classList.add('studio-portrait');
$('#total-count').textContent=String(catalogue.length).padStart(2,'0');document.querySelector('nav a span').textContent=String(catalogue.length).padStart(2,'0');
const featured=projects[0],featuredButton=$('.story-second [data-project]');
if(featured){featuredButton.dataset.project=featured.id;$('.story-second h2').textContent=featured.title+'。';$('.story-second .eyebrow').textContent=featured.kind==='video'?copy('featuredFilm','02 / FEATURED FILM'):copy('featuredPhoto','02 / FEATURED PHOTOGRAPH');$('.story-second>p:not(.eyebrow)').textContent=featured.description;featuredButton.firstChild.nodeValue=featured.kind==='video'?copy('viewFilm','查看短片 '):copy('viewPhoto','查看图片 ');$('.story-meta').textContent=featured.year+' / '+type(featured)+(profile.isDemo?' / DEMO':'');}
else{featuredButton.disabled=true;$('.story-second h2').textContent='等待下一段故事。';}
const nameButton=$('.name-reveal'),heading=$('.hero-heading');let namePinned=false,nameInside=false;
function revealName(open){heading.classList.toggle('is-revealed',open);nameButton.setAttribute('aria-expanded',String(open));$('#title-subtitle').setAttribute('aria-hidden',String(!open));}
nameButton.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){nameInside=true;revealName(true);}});nameButton.addEventListener('pointerleave',()=>{nameInside=false;if(!namePinned)revealName(false);});
nameButton.addEventListener('focus',()=>revealName(true));nameButton.addEventListener('blur',()=>{namePinned=false;if(!nameInside)revealName(false);});
nameButton.addEventListener('click',e=>{if(matchMedia('(hover:none)').matches||e.detail===0){namePinned=!namePinned;revealName(namePinned||nameInside);}});
// Analyse original artwork colours only when its detail view is opened.
renderProjects();measure();

for(const [key,selector] of Object.entries({tagline:'.hero-heading .eyebrow',collection:'.title-subtitle em',heroNote:'#hero-note',storyTitle:'.story-copy h2',storyText:'.story-copy>p:not(.eyebrow)',aboutTitle:'.about-copy h2'})){if(typeof profile[key]==='string')document.querySelector(selector).textContent=profile[key];}

if(profile.bio)document.querySelector('meta[name="description"]').content=profile.bio;
if(!catalogue.some(p=>p.demo||p.video&&p.video===profile.demoVideo||!p.cover&&p.cell)){const note=document.querySelector('.demo-note');if(note)note.hidden=true;}

// A viewport-anchored surface fades as a whole; the texture never travels with the cards.
(()=>{
 const archive=document.querySelector('#archive');if(!archive)return;
 const backdrop=document.createElement('div');backdrop.id='collection-backdrop';backdrop.setAttribute('aria-hidden','true');document.body.prepend(backdrop);
 let palette='white',raf=0,mix=document.documentElement.dataset.siteTheme==='black'?1:0,last=0;const reduceSurface=matchMedia('(prefers-reduced-motion: reduce)');
 const smooth=n=>{n=Math.max(0,Math.min(1,n));return n*n*(3-2*n)};
 const about=document.querySelector('#about'),contact=document.querySelector('main .contact-section'),footer=document.querySelector('body>footer');
 let tint=0;
 // Distance to the last scroll position keeps the end colour reachable on short phones.
 function paintContact(dt){
  const h=innerHeight,box=contact.getBoundingClientRect();
  const end=footer.getBoundingClientRect().bottom-h;
  const span=Math.max(1,h*.36,Math.min(h*.94,box.height+footer.offsetHeight,end-about.getBoundingClientRect().top+h*.16));
  const goal=smooth((span-end)/(span*.93));
  if(goal===tint)return;
  tint=reduceSurface.matches||Math.abs(goal-tint)<.001?goal:tint+(goal-tint)*(1-Math.exp(-dt*16));
  document.body.style.setProperty('--contact-progress',tint.toFixed(4));
  if(tint!==goal)request();
 }
 function paint(now){raf=0;const dt=last?Math.min(.06,(now-last)/1000):1/60;last=now;paintContact(dt);const target=palette==='black'?1:0;mix=reduceSurface.matches?target:mix+(target-mix)*(1-Math.exp(-12*dt));if(Math.abs(mix-target)<.0001)mix=target;backdrop.style.setProperty('--surface-dark',mix);const rect=archive.getBoundingClientRect(),height=innerHeight,phase=smooth((height-rect.top)/(height*.8))*smooth(rect.bottom/(height*.8));backdrop.style.opacity=String(phase);document.documentElement.style.setProperty('--flow-dark',mix);document.documentElement.style.setProperty('--global-dark',mix);archive.dataset.backgroundProgress=phase.toFixed(4);if(mix!==target)request();}
 function request(){if(!raf)raf=requestAnimationFrame(paint)}
 function select(id){palette=id==='black'?'black':'white';archive.dataset.palette=palette;backdrop.dataset.palette=palette;document.documentElement.dataset.siteTheme=palette;document.documentElement.style.colorScheme=palette==='black'?'dark':'light';document.querySelectorAll('[data-archive-palette]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.archivePalette===palette)));document.querySelector('meta[name="theme-color"]')?.setAttribute('content',palette==='black'?'#171717':'#fff');window.dispatchEvent(new CustomEvent('portfolio-theme-change',{detail:palette}));request();}
 const globalControl=document.createElement('div');globalControl.className='global-theme-controls';
 globalControl.innerHTML=['white','black'].map(id=>`<button data-archive-palette="${id}" aria-label="切换到${id==='white'?'浅色':'深色'}模式"><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">${id==='white'?'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':'<path d="M21 13.5A9 9 0 1 1 10.5 3 8 8 0 0 0 21 13.5Z"/>'}</svg></button>`).join('');
 document.querySelector('body>header').append(globalControl);
 let saved;try{saved=localStorage.getItem('ray-pan-archive-bw')}catch{}
 select(new URLSearchParams(location.search).get('palette')||saved||'white');
 document.addEventListener('click',e=>{const b=e.target.closest('[data-archive-palette]');if(!b)return;select(b.dataset.archivePalette);try{localStorage.setItem('ray-pan-archive-bw',palette)}catch{}});
 window.addEventListener('scroll',request,{passive:true});window.addEventListener('resize',request);window.addEventListener('load',request);window.addEventListener('portfolio-enter-progress',request);window.addEventListener('pageshow',request);
 if(window.ResizeObserver){
  const observer=new ResizeObserver(request);
  [archive,about,contact,footer].forEach(el=>observer.observe(el));
 }
 request();
})();
window.PortfolioContent?.apply(profile);
if(profile.cameraImage){const image=new Image();image.src=profile.cameraImage;image.className='camera-accent';image.alt='';document.querySelector('.camera-accent')?.replaceWith(image);}

// The first post-portrait scene is a manually cued, full-screen projector.
(()=>{
 const hero=$('.hero'),story=$('#story'),character=$('#character-story'),scene=$('#character-scene'),archive=$('#archive');
 document.documentElement.classList.add('editorial-redesign');
 const wall=document.createElement('div');wall.className='wall-pin cinema';hero.append(wall);
 hero.setAttribute('aria-labelledby','feature-title');
 story.hidden=true;story.setAttribute('aria-hidden','true');
 const arrow='<svg viewBox="0 0 28 24" width="24" height="22" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1 12H26M16 2l10 10-10 10"/></svg>';
 const titles={blue:['D50','OralCam'],wind:['Intensive','Whitening'],bloom:['C50','Flosser'],space:['D50','OralCam'],wild:['Y20','Pro']};
 const reel=projects.slice().sort((a,b)=>Number(b.id==='blue')-Number(a.id==='blue'));
 const num=n=>String(n).padStart(2,'0');
 let cursor=0;
 wall.innerHTML=`
 <div class="projections" aria-hidden="true">${reel.map((p,i)=>`<div data-still="${escapeHTML(p.id)}" style="background-image:url('${escapeHTML(p.preview||p.cover)}')"><img src="${escapeHTML(printSrc(p))}" fetchpriority="${i?'low':'auto'}" decoding="async" alt=""></div>`).join('')}</div>
 <div class="marquee">
  <div class="feature-text" aria-live="polite">
   <div class="feature-tag"></div>
   <h2 id="feature-title"></h2>
   <div class="feature-info"></div>
  </div>
  <button class="feature-play"><i></i><b>播放影片</b><small></small></button>
 </div>
 <div class="cue-panel" role="group" aria-label="切换精选作品">
  <div class="cue-count"><span></span><i></i>${num(reel.length)}</div>
  <div class="cue-frames">${reel.map((p,i)=>`<button data-cue="${i}" aria-label="切换到 ${escapeHTML(p.title)}">${cover(p)}</button>`).join('')}</div>
  <button class="cue-prev" aria-label="上一部精选">${arrow}</button><button class="cue-next" aria-label="下一部精选">${arrow}</button>
 </div>
 <div class="wall-copy"><a href="#archive">${arrow}全部作品 <sup>${num(catalogue.length)}</sup></a>${films.length?'<a href="#ai-films">AI 影像</a>':''}</div>`;
 const frames=wall.querySelector('.cue-frames'),play=wall.querySelector('.feature-play');
 function cue(index,initial=false){
  if(!reel.length){play.hidden=true;$('.cue-panel').hidden=true;$('#feature-title').textContent=profile.name;return}
  cursor=(index+reel.length)%reel.length;
  const p=reel[cursor],title=p.video?.includes(prints[p.id])?titles[p.id]:null;
  const tag=$('.feature-tag'),credit=$('.feature-info');
  tag.innerHTML='<i></i> SELECTED FILM &nbsp; / &nbsp; '+num(cursor+1);
  $('#feature-title').innerHTML=title?`${title[0]} <em>${title[1]}</em>`:escapeHTML(shortName(p));
  $('#feature-title').classList.toggle('long-name',!title||title[0].length>6);
  credit.textContent=[shortName(p),groupLabels[groupOf(p)],p.year].filter(Boolean).join('　/　');
  $('.cue-count span').textContent=num(cursor+1);
  play.querySelector('small').textContent=p.duration||'';
  play.querySelector('b').textContent=p.kind==='video'?'播放影片':'查看摄影';
  play.dataset.project=p.id;
  [...$('.projections').children].forEach((el,i)=>el.classList.toggle('current',i===cursor));
  [...frames.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===cursor)));
  const btn=frames.children[cursor];
  frames.scrollTo({left:btn.offsetLeft-frames.clientWidth/2+btn.offsetWidth/2,behavior:initial||reduced.matches?'instant':'smooth'});
  if(!initial&&Math.abs(hero.getBoundingClientRect().top)>2&&Math.abs(hero.getBoundingClientRect().top)<innerHeight*.55)scrollTo({top:top(hero),behavior:'instant'});
  if(!initial&&!reduced.matches){
   $('.feature-text').animate([{opacity:.05,transform:'translateY(22px)'},{opacity:1,transform:'none'}],{duration:660,easing:'cubic-bezier(.16,.8,.26,1)'});
  }
 }
 cue(0,true);
 frames.onclick=e=>{const b=e.target.closest('button');if(b)cue(Number(b.dataset.cue))};
 $('.cue-prev').onclick=()=>cue(cursor-1);$('.cue-next').onclick=()=>cue(cursor+1);
 if(reel.length<2)$('.cue-panel').hidden=true;
 window.addEventListener('keydown',e=>{
  if(!busy&&isWall()&&!ignore(e)&&!e.altKey&&!e.metaKey&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();cue(cursor+(e.key==='ArrowRight'?1:-1))}
 });
 let finger=null;
 wall.addEventListener('touchstart',e=>{finger=e.touches.length===1&&!e.target.closest('button,a,.cue-frames')?e.touches[0]:null},{passive:true});
 wall.addEventListener('touchend',e=>{if(!finger||busy)return;const t=e.changedTouches[0],dx=t.clientX-finger.clientX,dy=t.clientY-finger.clientY;finger=null;if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(dy)*1.35)cue(cursor+(dx<0?1:-1))},{passive:true});
 const top=e=>e.getBoundingClientRect().top+scrollY;
 const gate=()=>top(character)+Math.max(0,character.offsetHeight-scene.offsetHeight)*.79;
 let mode='portrait',busy=false,wallSteps=0,lastWheel=-Infinity,lastInput=-Infinity,touchStart=null,touchUsed=false,touchBlocked=false,hold=false,raf=0,last=0,speed=1,settleUntil=0;
 const offsets=[],activeAnimations=[];
 const hint=document.createElement('button');hint.className='portrait-continue';hint.textContent='向下滑动，进入精选作品 ↓';hint.hidden=true;scene.append(hint);hint.onclick=()=>transition('wall');
 function animate(el,frames,duration,delay=0){if(!el||reduced.matches)return;const a=el.animate(frames,{duration,delay,easing:'cubic-bezier(.22,1,.36,1)',fill:'both'});activeAnimations.push(a);return a}
 async function transition(destination){
  if(busy)return;busy=true;hold=false;hint.hidden=true;
  const toWall=destination==='wall',returning=toWall&&scrollY>=top(archive)-innerHeight*.7;
  const overlay=toWall?wall:archive,targetY=top(toWall?hero:archive),outgoing=returning?archive:toWall?scene:wall;
  // While changing stages, dissolve the incoming surface over the previous one.
  if(!toWall||returning)animate(outgoing,[{transform:'scale(1)'},{transform:'scale(.976)'}],700);
  const parent=overlay.parentNode,anchor=overlay.nextSibling,placeholder=document.createElement('div');
  placeholder.style.height=overlay.offsetHeight+'px';placeholder.setAttribute('aria-hidden','true');parent.insertBefore(placeholder,overlay);
  document.body.append(overlay);overlay.classList.add('stage-overlay');
  animate(overlay,[{opacity:0},{opacity:1}],630);
  $('body>header').classList.toggle('screen-nav',toWall);
  if(toWall){mode='wall';
   animate($('.marquee'),[{opacity:0,translate:'0 32px'},{opacity:1,translate:'0 0'}],760,55);
   animate($('.projections'),[{opacity:0,transform:'scale(1.055)'},{opacity:1,transform:'none'}],850);
   animate($('.cue-panel'),[{opacity:0,translate:'0 18px'},{opacity:1,translate:'0 0'}],580,220);
  }else{
   animate(archive.querySelector('.archive-top'),[{opacity:0,translate:'0 25px'},{opacity:1,translate:'0 0'}],680,40);
   animate(archive.querySelector('.archive-toolbar'),[{opacity:0},{opacity:1}],600,70);
   if(!filmStrip.hidden)animate(filmStrip,[{opacity:0,translate:'0 18px'},{opacity:1,translate:'0 0'}],670,95);
   archive.querySelectorAll('.project-card').forEach((e,i)=>{if(i<10)animate(e,[{opacity:0,translate:`0 ${35+(i%5)*7}px`},{opacity:1,translate:'0 0'}],650,80+(i%5)*55)});
  }
  request();await new Promise(r=>setTimeout(r,reduced.matches?0:910));
  overlay.classList.remove('stage-overlay');parent.insertBefore(overlay,anchor);placeholder.remove();
  scrollTo({top:targetY,behavior:'instant'});
  // Restore the outgoing element behind the now-opaque incoming stage.
  activeAnimations.splice(0).forEach(a=>a.cancel());
  await new Promise(requestAnimationFrame);
  busy=false;mode=toWall?'wall':'archive';settleUntil=performance.now()+160;
  if(location.hash==='#archive'||location.hash==='#top'){
   try{history.replaceState(history.state,'',toWall?'#top':'#archive')}catch{}
  }
  if(outgoing.contains(document.activeElement)){
   overlay.tabIndex=-1;overlay.focus({preventScroll:true});
  }
  request();
 }

 function isWall(){return Math.abs(scrollY-top(hero))<Math.max(8,innerHeight*.25)}
 function ignore(e){return document.documentElement.classList.contains('intro-pending')||currentProject||document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,dialog')}
 function handle(delta,fresh,e){if(ignore(e))return false;if(busy||performance.now()<settleUntil){e.preventDefault();return true}if(delta<0){hold=false;hint.hidden=true;const boundary=top(archive);if(scrollY>=boundary-4&&scrollY+delta<=boundary+4){e.preventDefault();if(fresh)transition('wall');return true}return false}if(delta===0)return false
  if(isWall()){
   e.preventDefault();if(Math.abs(scrollY-top(hero))>2)scrollTo({top:top(hero),behavior:'instant'});mode='wall';if(fresh)transition('archive');return true;
  }
  if(scrollY>=top(archive)-3)return false;
  if(scrollY>=gate()-3){e.preventDefault();if(fresh)transition('wall');else{hold=true;hint.hidden=false}return true}
  if(scrollY+delta>=gate()&&scrollY<top(hero)){e.preventDefault();scrollTo({top:gate(),behavior:'instant'});hold=true;hint.hidden=false;return true}
  return false;
 }
 document.addEventListener('click',e=>{if(busy){e.preventDefault();e.stopImmediatePropagation()}},true);
 window.addEventListener('wheel',e=>{if(e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;const now=performance.now(),fresh=now-lastWheel>240;lastWheel=lastInput=now;handle(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1),fresh,e)},{passive:false});
 window.addEventListener('touchstart',e=>{touchStart=e.touches.length===1?e.touches[0].clientY:null;touchUsed=touchBlocked=false},{passive:true});
 window.addEventListener('touchmove',e=>{if(touchStart===null||e.touches.length!==1)return;if(touchBlocked||busy){e.preventDefault();return}const d=touchStart-e.touches[0].clientY;
 if(finger&&Math.abs(e.touches[0].clientX-finger.clientX)>Math.abs(d))return;
 if(Math.abs(d)<18)return;lastInput=performance.now();if(handle(d,!touchUsed,e))touchBlocked=true;touchUsed=true},{passive:false});
 window.addEventListener('touchend',()=>{touchStart=null;lastInput=performance.now()},{passive:true});
 window.addEventListener('keydown',e=>{if(e.target.closest('button,a,input,textarea,select,dialog'))return;if(['ArrowDown','PageDown','ArrowUp','PageUp',' '].includes(e.key))handle((e.key==='ArrowUp'||e.key==='PageUp'||e.shiftKey?-1:1)*(e.key==='ArrowDown'||e.key==='ArrowUp'?50:innerHeight*.8),!e.repeat,e)});
 const brand=$('body>header .brand');
 brand.href='#top';brand.setAttribute('aria-label','返回精选放映');
 brand.onclick=e=>{if(scrollY>=top(archive)-3&&!e.ctrlKey&&!e.metaKey){e.preventDefault();transition('wall')}};
 document.querySelector('header nav a[href="#archive"]').onclick=e=>{
  if(isWall()){e.preventDefault();transition('archive')}
 };
 wall.querySelectorAll('a[href="#archive"]').forEach(a=>a.onclick=e=>{e.preventDefault();transition('archive')});
 window.addEventListener('scroll',()=>{
  if(!busy&&mode==='archive'&&scrollY<top(archive)-4&&scrollY>top(hero)+innerHeight*.3&&performance.now()-lastInput<500){transition('wall');return}
  if(!busy){if(isWall()){if(mode!=='wall')wallSteps=0;mode='wall';hold=false;hint.hidden=true}else if(scrollY<gate()-30){mode='portrait';hold=false;hint.hidden=true}else if(scrollY>=top(archive)-3)mode='archive';
   // Catch momentum that arrives after touch release, before two pages can overlap.
   if(scrollY>gate()+3&&scrollY<top(hero)-3&&performance.now()-lastInput<500){scrollTo({top:gate(),behavior:'instant'});hold=true;hint.hidden=false}}
  request();
 },{passive:true});
 function paint(now){raf=0;const dt=last?Math.min(.05,(now-last)/1000):0;last=now;const rect=hero.getBoundingClientRect(),visible=rect.bottom>0&&rect.top<innerHeight;
  const header=$('body>header'),show=visible||rect.top<0||mode==='wall'&&busy;header.style.opacity=show?'1':'0';header.style.transform=show?'none':'translateY(-30px)';header.inert=!show;
  if(!busy)header.classList.toggle('screen-nav',rect.bottom>header.offsetHeight/2&&rect.top<innerHeight);
 }
 function request(){if(!raf)raf=requestAnimationFrame(paint)}
 ['resize','load','portfolio-enter-progress','ai-room-closed'].forEach(n=>window.addEventListener(n,request));document.addEventListener('visibilitychange',()=>{last=0;request()});reduced.addEventListener('change',request);request();
 window.PortfolioRedesign={getState:()=>({mode,busy,wallSteps,speed,hold,gate:gate(),wallTop:top(hero),archiveTop:top(archive),offsets:[...offsets]}),transition};

})();

window.PortfolioContent?.apply(profile);
const mast=$('.archive-top>div');
mast.insertAdjacentHTML('afterbegin','<div class="folio-title" lang="en"><em>Selected</em> Works</div>');
$('.archive-intro').textContent=[...new Set(catalogue.map(p=>p.year).filter(Boolean))].sort().filter((v,i,a)=>!i||i===a.length-1).join(' — ');
$('.about-copy .eyebrow').textContent='BEHIND THE CAMERA';
if(profile.name.toUpperCase()==='RAY PAN')$('.about-copy h2').innerHTML='<span>Ray</span> <em>Pan</em>';else $('.about-copy h2').textContent=profile.name;
$('.about-signature>span').textContent=profile.role;
$('.about-signature small').textContent=profile.introFocus||'';
$('.contact-section .eyebrow').textContent='CONTACT  /  项目合作';
$('.contact-section button').innerHTML='Let’s <em>talk.</em> <span>↗</span>';
// AI films are an independent screening room. Leave the wall and its filters mounted.
(()=>{
 if(!films.length)return;
 const count=n=>String(n).padStart(2,'0'), root=document.documentElement;
 const hash='#ai-films', meta=$('meta[name="theme-color"]'), originalTitle=document.title;
 const years=[...new Set(films.map(p=>p.year).filter(Boolean))].sort();
 const date=years.length>1?years[0]+' — '+years.at(-1):years[0]||'';
 const links=[];
 for(const host of [$('.wall-copy'),$('header nav')]){
  const link=document.createElement('a');
  link.href=hash;link.className='film-entry';link.setAttribute('aria-haspopup','dialog');
  link.innerHTML='<i aria-hidden="true"></i>AI 影像 <span aria-hidden="true">↗</span>';
  if(host.matches('.wall-copy'))host.querySelector('a:last-of-type').replaceWith(link);
  else host.querySelector('[href="#archive"]').after(link);
  links.push(link);
 }
 const room=document.createElement('dialog');
 room.id='ai-room';room.setAttribute('aria-labelledby','ai-heading');
 const back='<svg width="21" height="17" viewBox="0 0 21 17" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20 8.5H2m7-7-7 7 7 7"/></svg>';
 const play='<svg width="19" height="22" viewBox="0 0 19 22" aria-hidden="true"><path fill="currentColor" d="M3 3Q3 1 5 2L18 10Q19.5 11 18 12L5 20Q3 21 3 19Z"/></svg>';
 room.innerHTML=`
 <div class="ai-sky" aria-hidden="true"><div class="ai-halo"></div><div class="ai-light"></div></div>
 <div class="ai-scroll"><div class="ai-page">
  <div class="ai-nav">
   <span class="ai-wordmark">${escapeHTML(profile.name)}<sup>®</sup></span>
   <button class="ai-return" autofocus>${back}返回作品集</button>
  </div>
  <div class="ai-layout">
   <div class="ai-copy">
    <div class="ai-kicker"><b></b> ${escapeHTML(date)}</div>
    <h1 id="ai-heading" lang="en">AI <em>Films</em></h1>
    <div class="ai-sub">AI 影像合集<sup>${count(films.length)}</sup></div>
   </div>
   <div class="ai-reel">${films.map((p,i)=>`
    <button class="ai-film" aria-label="播放 ${escapeHTML(p.title+' '+p.english+' '+p.duration)}" style="--order:${Math.min(3,i)}">
     <span class="ai-frame">
      <img src="${escapeHTML(p.preview||p.cover)}" alt="" draggable="false" decoding="async">
      <span class="ai-time">${escapeHTML(p.duration)}</span>
      <span class="ai-play">${play}</span>
     </span>
     <span class="ai-caption"><strong>${escapeHTML(p.english||p.title)}</strong><small>${escapeHTML(p.year)}</small></span>
    </button>`).join('')}</div>
  </div>
  <div class="ai-foot" aria-hidden="true"><span>RAY PAN &nbsp; / &nbsp; MOTION</span><b></b><i></i></div>
 </div></div>`;
 document.body.append(room);
 const player=document.createElement('dialog');player.id='ai-player';player.setAttribute('aria-labelledby','ai-now');
 player.innerHTML=`<div class="ai-nav"><button class="ai-stop" autofocus>${back}返回合集</button>
 <div class="ai-controls"><button aria-label="上一部">${back}</button><span></span><button aria-label="下一部">${back}</button></div></div>
 <div class="ai-screen"></div><div class="ai-details"><h2 id="ai-now"></h2><p></p></div>`;
 document.body.append(player);
 const screen=player.querySelector('.ai-screen'),controls=player.querySelector('.ai-controls'),scroll=room.querySelector('.ai-scroll');
 controls.hidden=films.length<2;
 let selected=0,origin=null,showing=false,savedMeta='',stopping=false,waiting=false;
 function grain(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=170;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const noise=ctx.createImageData(170,170);
  for(let i=0;i<noise.data.length;i+=4){
   noise.data[i]=noise.data[i+1]=noise.data[i+2]=Math.random()*255;noise.data[i+3]=255;
  }
  ctx.putImageData(noise,0,0);room.style.setProperty('--grain','url('+canvas.toDataURL()+')');
 }
 function reveal(){
  if(showing)return;
  showing=true;
  if(!room.open){
   if(!room.style.getPropertyValue('--grain'))grain();
   savedMeta=meta.content;
   root.style.setProperty('--ai-scrollbar',(innerWidth-root.clientWidth)+'px');
   root.classList.add('ai-lock');room.showModal();scroll.scrollTop=0;
   room.getBoundingClientRect();
  }
  room.classList.add('is-shown');meta.content='#080f22';document.title='AI 影像合集 — '+profile.name;
 }
 async function conceal(){
  if(!showing)return;
  showing=false;room.classList.remove('is-shown');meta.content=savedMeta;document.title=originalTitle;
  await Promise.allSettled(room.getAnimations().map(a=>a.finished));
  if(showing)return;
  room.close();root.classList.remove('ai-lock');root.style.removeProperty('--ai-scrollbar');window.dispatchEvent(new Event('ai-room-closed'));
  const where=origin;
  if(where)where.focus({preventScroll:true});
  origin=null;
 }
 function watch(i){
  if(stopping)return;
  selected=(i+films.length)%films.length;
  const p=films[selected];
  player.querySelector('.ai-stop').lastChild.textContent=origin?.matches('.strip-film')?'返回作品':'返回合集';
  if(!player.open){player.showModal();player.getBoundingClientRect();player.classList.add('is-shown')}
  controls.querySelector('span').textContent=count(selected+1)+' / '+count(films.length);
  $('#ai-now').textContent=[p.english,p.title].filter(Boolean).join(' · ');
  player.querySelector('p').textContent=[p.year,p.role,p.description].filter(Boolean).join('  /  ');
  screen.querySelector('video')?.pause();
  const video=document.createElement('video');video.controls=true;video.playsInline=true;video.poster=p.preview||p.cover;
  video.setAttribute('controlslist','nodownload');video.setAttribute('aria-label',p.title);
  video.oncontextmenu=e=>e.preventDefault();
  video.onerror=()=>{
   if(video.parentNode!==screen)return;
   const retry=document.createElement('button');retry.textContent='影片加载失败，点击重试 ↻';
   retry.onclick=()=>watch(selected);screen.replaceChildren(retry);
  };
  video.src=p.video;screen.replaceChildren(video);
  video.play().catch(()=>{}); // Native controls remain available when autoplay is restricted.
 }
 async function stop(){
  if(!player.open||stopping)return;
  stopping=true;screen.querySelector('video')?.pause();player.classList.remove('is-shown');
  await Promise.allSettled(player.getAnimations().map(a=>a.finished));
  screen.replaceChildren();player.close();stopping=false;
 }
 function exitPlayer(){if(origin?.matches('.strip-film'))leave();else stop()}
 player.querySelector('.ai-stop').onclick=exitPlayer;
 player.oncancel=e=>{e.preventDefault();exitPlayer()};
 controls.firstElementChild.onclick=()=>watch(selected-1);
 controls.lastElementChild.onclick=()=>watch(selected+1);
 player.onkeydown=e=>{
  if(e.target.tagName!=='VIDEO'&&films.length>1&&['ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault();watch(selected+(e.key==='ArrowRight'?1:-1));
  }
 };
 room.querySelectorAll('.ai-film').forEach((button,i)=>button.onclick=()=>watch(i));
 // No navigation or reload on entry. The original document remains at its exact position.
 function openFrom(link){
  if(showing||waiting)return;
  origin=link;
  try{history.pushState({aiRoom:true},'',hash)}catch{} // sandboxed editor preview
  reveal();
 }
 function leave(){
  if(waiting||!showing)return;
  if(location.hash===hash&&history.state?.aiRoom){waiting=true;history.back();return}
  if(location.hash===hash){
   try{history.replaceState(null,'',location.pathname+location.search+'#archive')}catch{}
  }
  stop();conceal();
 }
 function route(){
  waiting=false;
  if(location.hash===hash)reveal();
  else{stop();conceal()}
 }
 for(const link of links)link.onclick=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();openFrom(link);
 };
 // Keep the archive mounted when a selection is played directly.
 filmStrip.addEventListener('click',e=>{
  const target=e.target.closest('.strip-link,.strip-film');
  if(!target||showing||waiting)return;
  if(target.tagName==='A'&&(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey))return;
  e.preventDefault();
  openFrom(target);
  if(target.matches('.strip-film'))watch(Number(target.dataset.filmIndex));
 });
 room.querySelector('.ai-return').onclick=leave;
 room.oncancel=e=>{e.preventDefault();leave()};
 addEventListener('popstate',route);addEventListener('hashchange',route);
 if(location.hash===hash){
  scrollTo({top:$('#archive').getBoundingClientRect().top+scrollY,behavior:'instant'});
  origin=$('.strip-link')||links[1];reveal();
 }
})();

// Keep category and search interactions within the selected works.
document.querySelector('.filters').addEventListener('click',e=>{
 if(!e.target.closest('button'))return;
 if($('#archive').getBoundingClientRect().top < -100)$('#archive').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
});
document.addEventListener('keydown',e=>{
 if(e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!$('dialog[open]')&&!e.target.closest('input,textarea,select')&&$('#archive').getBoundingClientRect().top<innerHeight&&$('#archive').getBoundingClientRect().bottom>0){
  e.preventDefault();$('#search').focus();$('#search').select();
 }
});
