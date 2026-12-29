/* Individual resets reuse each slider's normal edit/undo/render path. */
(() => {
  const entries=new Map();
  const maskDefaults={exposure:0,saturation:0,temperature:0,feather:60,width:.25,height:.25,angle:0,amount:100,size:.35};
  function defaultValue(input){
    const key=input.dataset.key;
    if(key?.startsWith('mask.'))return maskDefaults[key.slice(5)]??0;
    if(key&&state.config)return valueAt(state.config.default_recipe,key)??0;
    return Number(input.defaultValue||0);
  }
  function syncInput(input,button){
      const value=defaultValue(input),label=input.getAttribute('aria-label')||input.closest('.slider')?.querySelector('label,span')?.textContent||({split:'Comparison split',sweepEV:'Exposure offset',exportQuality:'JPEG quality'}[input.id])||'Slider';
      button.title=`Reset ${label} to ${value}`;button.setAttribute('aria-label',button.title);
      // Draw the filled part from the neutral position for two-sided adjustments.
      const min=Number(input.min),span=Number(input.max)-min;
      const center=min<0 && Number(input.max)>0 ? -min/span : 0;
      const pos=(Number(input.value)-min)/span;
      input.style.setProperty('--start',Math.min(pos,center)*100+'%');
      input.style.setProperty('--end',Math.max(pos,center)*100+'%');
      const disabled=input.disabled||Math.abs(Number(input.value)-value)<1e-8;
      if(button.disabled!==disabled)button.disabled=disabled;
  }
  function sync(){
    for(const [input,button] of entries)syncInput(input,button);
  }
  function install(){
    document.querySelectorAll('input[type="range"]').forEach(input=>{
      if(entries.has(input))return;
      const button=document.createElement('button');button.type='button';button.className='sliderReset';
      button.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6a5 5 0 1 1-.1 4M3 2v4h4"/></svg>';
      const output=input.nextElementSibling?.tagName==='OUTPUT'?input.nextElementSibling:null;
      const row=input.closest('.slider');
      if(row){row.classList.add('hasSliderReset');(output||input).after(button);}
      else{
        const group=document.createElement('span');group.className='rangeResetGroup';input.before(group);group.append(input);if(output)group.append(output);group.append(button);
      }
      entries.set(input,button);
      button.addEventListener('click',e=>{
        e.preventDefault();e.stopPropagation();if(input.disabled)return;
        if(input.dataset.key){if(!state.current)return;snapshot();state.live=null;}
        input.value=defaultValue(input);
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));sync();
      });
      input.addEventListener('input',()=>syncInput(input,button));
      input.addEventListener('change',()=>syncInput(input,button));
    });sync();
  }
  const original=refreshControls;refreshControls=function(){original();install()};
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='attributes'){
        if(entries.has(record.target))syncInput(record.target,entries.get(record.target));
      }else if(record.target.tagName==='OUTPUT'){
        const input=record.target.previousElementSibling;
        if(entries.has(input))syncInput(input,entries.get(input));
      }else if([...record.addedNodes].some(node=>node.nodeType===1 && (node.matches('input[type=range]')||node.querySelector('input[type=range]')))){
        install();
        break;
      }
    }
  }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  install();
})();
