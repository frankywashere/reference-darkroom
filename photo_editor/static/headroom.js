/* Diagnostics never write photo recipes or catalog state. */
$('#lightControls').insertAdjacentHTML('afterend','<button id="openHeadroom" class="headroomOpen">RAW headroom & exposure sweep…</button>');
document.body.insertAdjacentHTML('beforeend',`<dialog id="headroomDialog" aria-labelledby="headroomTitle"><header><div><h2 id="headroomTitle">RAW headroom & exposure sweep</h2><p id="headroomFile"></p></div><button id="closeHeadroom">Close</button></header><div class="headroomBody"><section id="sensorReport" aria-live="polite"></section><section class="sweepSection"><h3>Temporary exposure sweep</h3><p>Preview only — your saved edits and originals are unchanged. Look for real texture returning, not just a white area turning gray or black turning noisy.</p><div class="sweepControls"><label>Starting look <select id="sweepBase"><option value="current">Current edits</option><option value="neutral">Neutral (bypass tone, curve and local edits)</option></select></label><label>Exposure offset <input id="sweepEV" type="range" min="-6" max="6" step="0.5" value="0"><output id="sweepValue">0 EV</output></label></div><div id="sweepStops" role="group" aria-label="Exposure sweep stops"></div><p id="sweepStatus" aria-live="polite"></p><img id="sweepImage" alt="Temporary exposure diagnostic preview"><small>Reduced-resolution preview, not a native-pixel noise assessment. EV is relative to the chosen developed baseline, not an estimate of sensor dynamic range.</small></section></div></dialog>`);
let headroomSession=0,headroomPhoto=null,headroomRecipe=null,sweepController=null,sensorController=null,sweepURL=null,sweepTimer=null;
function sensorMarkup(s){
  const pct=n=>Number(n).toFixed(3)+'%';
  return `<h3>Original sensor samples</h3><div class="sensorCards"><div><b>${pct(s.saturated_percent)}</b><span>At/above nominal white</span></div><div><b>${pct(s.at_black_percent)}</b><span>At/below nominal black</span></div><div><b>${pct(s.weak_signal_percent)}</b><span>Weak positive signal (&lt;1/256 range)</span></div><div><b>${pct(s.within_one_stop_percent)}</b><span>Within 1 stop of white, not clipped</span></div></div><p>These percentages count individual color-filter sensor sites, <b>not complete RGB pixels</b>. Saturated sites have lost their original intensity; neighboring channels may still help reconstruction. Weak signal can contain detail, noise, or both.</p><div class="sensorTable"><table><thead><tr><th>Channel</th><th>Black / white</th><th>At white</th><th>At black</th><th>Bright-tail headroom*</th><th>Dark variation†</th><th>Signal / variation†</th></tr></thead><tbody>${s.channels.map(c=>`<tr><td>${escapeHtml(c.channel)}</td><td>${c.black_level} / ${c.white_level}</td><td>${pct(c.saturated_percent)}</td><td>${pct(c.at_black_percent)}</td><td>${c.p999_headroom_ev===null?'Unavailable':c.p999_headroom_ev.toFixed(2)+' EV'}</td><td>${c.dark_variation_dn===null?'Unavailable':c.dark_variation_dn.toFixed(2)+' DN'}</td><td>${c.dark_signal_variation_ratio===null?'Unavailable':c.dark_signal_variation_ratio.toFixed(1)}</td></tr>`).join('')}</tbody></table></div><small>* Distance from the channel's 99.9th-percentile black-subtracted signal to nominal saturation. Brighter outliers may already clip. This is capture headroom, <b>not recoverable stops</b>.<br>† Rough proxy from same-color neighbor differences in the darkest 1% of the sensor range. Scene texture and gradients contaminate it; this is not calibrated read noise or measured camera dynamic range. Unavailable means insufficient data or unresolved variation.<br>${escapeHtml(s.scope)} White-level source: ${escapeHtml(s.white_level_source)}. ${escapeHtml(s.decoder)}. Results depend on decoder calibration and RAW compression.</small>`;
}
async function renderSweep(){
  if(!headroomPhoto||!$('#headroomDialog').open)return;
  sweepController?.abort();const controller=sweepController=new AbortController(),session=headroomSession;
  const offset=+$('#sweepEV').value;$('#sweepValue').value=`${offset>0?'+':''}${offset} EV`;
  for(const b of $$('#sweepStops button'))b.classList.toggle('active',+b.dataset.ev===offset);
  const base=structuredClone($('#sweepBase').value==='neutral'?state.config.default_recipe:headroomRecipe);base.exposure=(Number(base.exposure)||0)+offset;
  $('#sweepStatus').textContent='Rendering temporary preview…';
  try{if(!state.linearReady||headroomPhoto!==state.current)throw new Error('Wait for the editable photo to finish loading.');
    const rendered=state.liveRenderer.render(base,0,{side:1400}),copy=document.createElement('canvas');copy.width=rendered.width;copy.height=rendered.height;copy.getContext('2d').drawImage(rendered,0,0);renderHighBit();
    const blob=await new Promise(resolve=>copy.toBlob(resolve,'image/png'));if(!blob)throw new Error('Preview unavailable');if(controller.signal.aborted||session!==headroomSession)return;
    if(sweepURL)URL.revokeObjectURL(sweepURL);sweepURL=URL.createObjectURL(blob);$('#sweepImage').src=sweepURL;$('#sweepImage').hidden=false;$('#sweepStatus').textContent=`${offset>0?'+':''}${offset} EV offset · ${$('#sweepBase').selectedOptions[0].textContent} · no edits applied`;
  }catch(e){if(e.name!=='AbortError'&&session===headroomSession)$('#sweepStatus').textContent=e.message}
}
for(const ev of [-6,-4,-2,0,2,4,6]){const b=document.createElement('button');b.dataset.ev=ev;b.textContent=`${ev>0?'+':''}${ev} EV`;b.onclick=()=>{clearTimeout(sweepTimer);$('#sweepEV').value=ev;renderSweep()};$('#sweepStops').append(b)}
$('#sweepEV').oninput=()=>{clearTimeout(sweepTimer);$('#sweepValue').value=`${$('#sweepEV').value} EV`;sweepTimer=setTimeout(renderSweep,180)};
$('#sweepBase').onchange=()=>renderSweep();
$('#closeHeadroom').onclick=()=>$('#headroomDialog').close();
$('#headroomDialog').addEventListener('close',()=>{headroomSession++;clearTimeout(sweepTimer);sweepController?.abort();sensorController?.abort();if(sweepURL)URL.revokeObjectURL(sweepURL);sweepURL=null;$('#sweepImage').removeAttribute('src');headroomPhoto=null});
$('#openHeadroom').onclick=async()=>{
  if(!state.current)return;const session=++headroomSession;headroomPhoto=state.current;headroomRecipe=structuredClone(recipe());$('#headroomFile').textContent=headroomPhoto.name;$('#sweepEV').value=0;$('#sweepBase').value='current';$('#sweepImage').hidden=true;$('#headroomDialog').showModal();$('#closeHeadroom').focus();renderSweep();
  const raw=PhotoPairs.format(headroomPhoto)==='raw';
  $('#headroomTitle').textContent=raw?'RAW headroom & exposure sweep':'Exposure sweep';
  if(!raw){
    $('#sensorReport').textContent='For sensor measurements, open the original RAW file.';
    return;
  }
  $('#sensorReport').textContent='Reading original sensor samples…';const controller=sensorController=new AbortController();
  try{const res=await fetch(`/api/raw-headroom?path=${encodeURIComponent(headroomPhoto.path)}`,{signal:controller.signal});if(!res.ok){let message='Restart the photo engine to enable RAW diagnostics.';try{message=(await res.json()).detail||message}catch{}throw new Error(message)}const s=await res.json();if(session===headroomSession)$('#sensorReport').innerHTML=sensorMarkup(s)}catch(e){if(e.name!=='AbortError'&&session===headroomSession)$('#sensorReport').textContent=e.message}
};
