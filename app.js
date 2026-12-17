const STORAGE_KEY = "laBibliotheque.stories.v1";
const supabaseReady = Boolean(window.supabase && window.SUPABASE_URL && window.SUPABASE_ANON_KEY && !window.SUPABASE_URL.includes("YOUR_PROJECT") && !window.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE"));
const db = supabaseReady ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY) : null;
let authUser = null, isSigningUp = false, isPasswordRecovery = false, cloudSyncQueue = Promise.resolve();
let stories = loadStories(), currentStoryId = null, currentChapterIndex = 0, editingChapterId = null;
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
function loadStories(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]")}catch{return []}}
function localKey(){return authUser?`${STORAGE_KEY}.${authUser.id}`:STORAGE_KEY}
function save(){localStorage.setItem(localKey(),JSON.stringify(stories));renderAll();if(authUser&&db)queueCloudSave()}
function queueCloudSave(){cloudSyncQueue=cloudSyncQueue.then(syncAllStories).catch(err=>{console.error(err);setSyncStatus("Erreur de synchronisation",true)});return cloudSyncQueue}
async function syncAllStories(){if(!authUser||!db)return;setSyncStatus("Synchronisation…");if(!stories.length){setSyncStatus("Synchronisé");return}const rows=stories.map(story=>({user_id:authUser.id,story_id:String(story.id),data:story,updated_at:new Date().toISOString()}));const {error}=await db.from("stories").upsert(rows,{onConflict:"user_id,story_id"});if(error)throw error;setSyncStatus("Synchronisé")}
async function deleteCloudStory(id){if(!authUser||!db)return;const {error}=await db.from("stories").delete().eq("user_id",authUser.id).eq("story_id",String(id));if(error)throw error}
function setSyncStatus(label,isError=false){const el=$("#sync-status");if(!el)return;el.innerHTML=`<i></i> ${escapeHTML(label)}`;el.classList.toggle("sync-error",isError)}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
function escapeHTML(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function words(s){return (s.trim().match(/\S+/g)||[]).length}
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2600)}
function go(page){$$(".page").forEach(p=>p.classList.remove("active"));$("#page-"+page)?.classList.add("active");$$(".nav-link").forEach(n=>n.classList.toggle("active",n.dataset.page===page));$("#crumb").textContent=({home:"ACCUEIL",library:"BIBLIOTHÈQUE",import:"IMPORTER",generate:"GÉNÈRE",reader:"LECTURE"})[page]||page.toUpperCase();$("#sidebar").classList.remove("open");if(page==="library")renderLibrary();window.scrollTo({top:0,behavior:"smooth"})}
$$("[data-page]").forEach(el=>el.addEventListener("click",()=>go(el.dataset.page)));
$("#mobile-menu").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
function card(story,i){const count=story.chapters?.length||0;const description=story.description||"Aucune description pour le moment.";const cover=story.cover?`style="background-image:linear-gradient(180deg,#080b18aa,#080b1870),url('${story.cover}');background-size:cover;background-position:center"`:"";return `<article class="story-card" data-open="${story.id}"><div class="story-art variant-${i%4}" ${cover}>${story.cover?"":`<span class="art-glyph">${["✧","◈","☾","✦"][i%4]}</span>`}<span class="art-index">NO. ${String(i+1).padStart(2,"0")}</span></div><div class="story-info"><h3>${escapeHTML(story.title)}</h3><p>${escapeHTML(description)}</p><div class="story-foot"><span>${count} chapitre${count>1?"s":""}</span><b>Ouvrir →</b></div></div></article>`}
function bindCards(){ $$("[data-open]").forEach(c=>c.addEventListener("click",()=>openStory(c.dataset.open)))}
function renderHome(){const recent=[...stories].sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,3);$("#recent-grid").innerHTML=recent.map((s,i)=>card(s,i)).join("");$("#home-empty").style.display=stories.length?"none":"block";$("#recent-grid").style.display=stories.length?"grid":"none";bindCards();const chapters=stories.reduce((n,s)=>n+(s.chapters?.length||0),0),wordCount=stories.reduce((n,s)=>n+(s.chapters||[]).reduce((m,c)=>m+words(c.content),0),0);$("#stat-stories").textContent=stories.length;$("#stat-chapters").textContent=chapters;$("#stat-words").textContent=wordCount.toLocaleString("fr-FR");$("#nav-count").textContent=stories.length}
function renderLibrary(){const q=$("#search-input").value.toLowerCase().trim(),sort=$("#sort-select").value;let list=stories.filter(s=>(s.title+" "+(s.description||"")).toLowerCase().includes(q));if(sort==="az")list.sort((a,b)=>a.title.localeCompare(b.title,"fr"));else if(sort==="old")list.sort((a,b)=>a.createdAt-b.createdAt);else list.sort((a,b)=>b.updatedAt-a.updatedAt);$("#library-grid").innerHTML=list.map(card).join("");$("#library-empty").style.display=list.length?"none":"block";$("#library-grid").style.display=list.length?"grid":"none";bindCards()}
function renderAll(){renderHome();if($("#page-library").classList.contains("active"))renderLibrary()}
$("#search-input").addEventListener("input",renderLibrary);$("#sort-select").addEventListener("change",renderLibrary);
function makeStory(title,description,content,chapterTitle="Chapitre 1",cover=null){const s={id:uid(),title,description,cover,createdAt:Date.now(),updatedAt:Date.now(),chapters:[]};if(content.trim())s.chapters.push({id:uid(),title:chapterTitle.trim()||"Chapitre 1",content});stories.unshift(s);save();toast("Histoire ajoutée à ta bibliothèque.");openStory(s.id)}
$("#new-story-form").addEventListener("submit",e=>{e.preventDefault();const title=$("#story-title").value.trim();if(!title)return;makeStory(title,$("#story-description").value.trim(),$("#story-content").value,$("#story-chapter-name").value||"Chapitre 1",newStoryCover);newStoryCover=null;$("#cover-preview").hidden=true;e.target.reset()});
let newStoryCover=null, editStoryCover=null;
function readCover(file){return new Promise((resolve,reject)=>{if(!file||!file.type.startsWith("image/"))return reject(new Error("Image invalide"));const reader=new FileReader();reader.onload=()=>{const img=new Image();img.onload=()=>{const max=900,scale=Math.min(1,max/Math.max(img.width,img.height)),canvas=document.createElement("canvas");canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL("image/jpeg",.78))};img.onerror=reject;img.src=reader.result};reader.onerror=reject;reader.readAsDataURL(file)})}
function previewCover(selector,data){const el=$(selector);if(data){el.innerHTML=`<img src="${data}" alt="Aperçu de la couverture">`;el.hidden=false}else{el.innerHTML="";el.hidden=true}}
$("#story-cover").addEventListener("change",async e=>{try{newStoryCover=await readCover(e.target.files[0]);previewCover("#cover-preview",newStoryCover)}catch{toast("Impossible de lire cette image.")}});
$("#edit-cover-input").addEventListener("change",async e=>{try{editStoryCover=await readCover(e.target.files[0]);previewCover("#edit-cover-preview",editStoryCover)}catch{toast("Impossible de lire cette image.")}});
async function extractDocument(file){
 const ext=file.name.split(".").pop().toLowerCase();
 if(["txt","md","text","json"].includes(ext))return file.text();
 if(ext==="rtf"){const raw=await file.text();return raw.replace(/\\\\'[0-9a-fA-F]{2}/g," ").replace(/\\\\[a-zA-Z]+-?\\d* ?/g," ").replace(/[{}]/g,"").replace(/\\\\\\\\/g,"\\\\").trim()}
 if(["html","htm"].includes(ext)){const doc=new DOMParser().parseFromString(await file.text(),"text/html");return doc.body.innerText||doc.body.textContent||""}
 if(ext==="docx"){if(!window.mammoth)throw new Error("Le lecteur DOCX n'est pas chargé.");const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});return result.value}
 if(ext==="pdf"){if(!window.pdfjsLib)throw new Error("Le lecteur PDF n'est pas chargé.");pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;let pages=[];for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i),content=await page.getTextContent();pages.push(content.items.map(x=>x.str).join(" "))}return pages.join("\\n\\n")}
 throw new Error("Format non pris en charge.");
}
async function importFile(file){if(!file)return;try{const content=await extractDocument(file);const title=file.name.replace(/\\.[^.]+$/,"").replace(/[_-]/g," ");makeStory(title,"Importé depuis un fichier",content,"Texte importé");$("#file-input").value=""}catch(err){toast(err.message||"Impossible de lire ce fichier.")}}
$("#file-input").addEventListener("change",e=>importFile(e.target.files[0]));
const dz=$("#drop-zone");["dragenter","dragover"].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add("dragover")}));["dragleave","drop"].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove("dragover")}));dz.addEventListener("drop",e=>importFile(e.dataTransfer.files[0]));
function openStory(id){const s=stories.find(x=>x.id===id);if(!s)return;currentStoryId=id;currentChapterIndex=0;renderReader();go("reader")}
function currentStory(){return stories.find(s=>s.id===currentStoryId)}
function renderReader(){const s=currentStory();if(!s)return;$("#reader-title").textContent=s.title;$("#reader-description").textContent=s.description||"Un récit de ton univers.";$("#reader-meta").textContent=`${s.chapters.length} CHAPITRE${s.chapters.length>1?"S":""}  •  MODIFIÉ ${new Date(s.updatedAt).toLocaleDateString("fr-FR")}`;$("#chapter-list").innerHTML=s.chapters.map((c,i)=>`<button class="chapter-link ${i===currentChapterIndex?"active":""}" data-chapter="${i}">${String(i+1).padStart(2,"0")} · ${escapeHTML(c.title)}</button>`).join("")||'<p style="font-size:10px;color:#8490ad">Aucun chapitre. Ajoute le premier !</p>';$$("[data-chapter]").forEach(b=>b.addEventListener("click",()=>{currentChapterIndex=Number(b.dataset.chapter);renderReader()}));const c=s.chapters[currentChapterIndex];$("#chapter-kicker").textContent=c?`CHAPITRE ${String(currentChapterIndex+1).padStart(2,"0")}`:"COMMENCE TON HISTOIRE";$("#chapter-title").textContent=c?.title||"Aucun chapitre pour le moment";$("#chapter-body").textContent=c?.content||"Ton histoire est prête à accueillir son premier chapitre. Utilise le bouton + dans le sommaire pour commencer à écrire.";$("#prev-chapter").disabled=currentChapterIndex<=0;$("#next-chapter").disabled=!c||currentChapterIndex>=s.chapters.length-1;$("#reader-meta").textContent=`${s.chapters.length} CHAPITRE${s.chapters.length>1?"S":""}  •  ${s.chapters.reduce((n,x)=>n+words(x.content),0).toLocaleString("fr-FR")} MOTS`}
$("#back-library").addEventListener("click",()=>go("library"));$("#prev-chapter").addEventListener("click",()=>{if(currentChapterIndex>0){currentChapterIndex--;renderReader()}});$("#next-chapter").addEventListener("click",()=>{const s=currentStory();if(s&&currentChapterIndex<s.chapters.length-1){currentChapterIndex++;renderReader()}});
function showModal(id){$("#"+id).classList.add("open")}function hideModal(id){$("#"+id).classList.remove("open")}
$$("[data-close]").forEach(b=>b.addEventListener("click",()=>hideModal(b.dataset.close)));
$$(".modal-backdrop").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)hideModal(m.id)}));
function newChapter(){editingChapterId=null;$("#chapter-modal-title").textContent="Ajouter un chapitre";$("#chapter-name").value=`Chapitre ${(currentStory()?.chapters.length||0)+1}`;$("#chapter-text").value="";showModal("chapter-modal")}
$("#add-chapter-top").addEventListener("click",newChapter);
$("#chapter-list").addEventListener("dblclick",e=>{const b=e.target.closest("[data-chapter]");if(!b)return;const s=currentStory(),c=s.chapters[Number(b.dataset.chapter)];if(!c)return;editingChapterId=c.id;$("#chapter-modal-title").textContent="Modifier le chapitre";$("#chapter-name").value=c.title;$("#chapter-text").value=c.content;showModal("chapter-modal")});
$("#chapter-form").addEventListener("submit",e=>{e.preventDefault();const s=currentStory();if(!s)return;const title=$("#chapter-name").value.trim();if(editingChapterId){const c=s.chapters.find(x=>x.id===editingChapterId);if(c){c.title=title;c.content=$("#chapter-text").value;currentChapterIndex=s.chapters.indexOf(c)}}else{s.chapters.push({id:uid(),title,content:$("#chapter-text").value});currentChapterIndex=s.chapters.length-1}s.updatedAt=Date.now();save();renderReader();hideModal("chapter-modal");toast("Chapitre enregistré.")});
$("#edit-story").addEventListener("click",()=>{const s=currentStory();if(!s)return;$("#edit-title-input").value=s.title;$("#edit-desc-input").value=s.description||"";editStoryCover=s.cover||null;previewCover("#edit-cover-preview",editStoryCover);$("#edit-cover-input").value="";showModal("edit-modal")});
$("#edit-form").addEventListener("submit",e=>{e.preventDefault();const s=currentStory();if(!s)return;s.title=$("#edit-title-input").value.trim();s.description=$("#edit-desc-input").value.trim();s.cover=editStoryCover;s.updatedAt=Date.now();save();renderReader();hideModal("edit-modal");toast("Histoire mise à jour.")});
$("#remove-cover").addEventListener("click",()=>{editStoryCover=null;previewCover("#edit-cover-preview",null);$("#edit-cover-input").value=""});
$("#delete-story").addEventListener("click",()=>{const s=currentStory();if(!s||!confirm(`Supprimer « ${s.title} » et tous ses chapitres ? Cette action est irréversible.`))return;stories=stories.filter(x=>x.id!==s.id);currentStoryId=null;save();if(authUser)deleteCloudStory(s.id).catch(err=>{console.error(err);toast("Erreur lors de la suppression en ligne.")});hideModal("edit-modal");go("library");toast("Histoire supprimée.")});
function downloadStory(){const s=currentStory();if(!s)return;const text=[s.title,s.description||"",...s.chapters.flatMap((c,i)=>[`\n${c.title||"Chapitre "+(i+1)}`,c.content])].join("\n\n");const blob=new Blob([text],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=s.title.replace(/[^a-z0-9-_ ]/gi,"").trim().replace(/\s+/g,"_")+".txt";a.click();URL.revokeObjectURL(url);toast("Export prêt.")}
$("#export-story").addEventListener("click",downloadStory);
$("#add-chapter-top").title="Ajouter un chapitre";
document.addEventListener("keydown",e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();go("library");$("#search-input").focus()}if(e.key==="Escape")$$(".modal-backdrop.open").forEach(m=>hideModal(m.id))});
initApp();


// --- Authentification et synchronisation Supabase ---
function showAuthMode(signup=false){isSigningUp=signup;isPasswordRecovery=false;$("#auth-heading").textContent=signup?"Créer un compte":"Se connecter";$("#auth-intro").textContent=signup?"Crée ton espace personnel pour conserver tes histoires en ligne.":"Connecte-toi pour retrouver tes histoires sur tous tes appareils.";$("#signup-name-wrap").hidden=!signup;$("#reset-password-wrap").hidden=true;$("#auth-password").hidden=false;$("#auth-password").required=true;$("#auth-email").required=true;$("label[for='auth-password']").hidden=false;$("#auth-submit").textContent=signup?"Créer mon compte":"Se connecter";$("#auth-switch").textContent=signup?"J'ai déjà un compte":"Créer un compte";$("#forgot-password").hidden=signup;$("#auth-message").textContent="";$("#auth-panel").hidden=false;$("#account-panel").hidden=true}
function showAccountPanel(){if(!authUser){showAuthMode(false);showModal("account-modal");return}$("#auth-panel").hidden=true;$("#account-panel").hidden=false;$("#account-email").textContent=authUser.email||"Compte utilisateur";$("#account-message").textContent="";showModal("account-modal")}
function updateAccountButton(){const b=$("#account-button");if(authUser){b.textContent="Mon compte";setSyncStatus("Compte synchronisé")}else{b.textContent="Se connecter";setSyncStatus(supabaseReady?"Mode invité":"Configuration Supabase requise")}}
async function loadStoriesForUser(user){
  const {data,error}=await db.from("stories").select("story_id,data").eq("user_id",user.id).order("updated_at",{ascending:false});
  if(error)throw error;
  const userLocal=localStorage.getItem(`${STORAGE_KEY}.${user.id}`);
  if(data&&data.length){stories=data.map(row=>row.data);localStorage.setItem(`${STORAGE_KEY}.${user.id}`,JSON.stringify(stories));renderAll();setSyncStatus("Bibliothèque synchronisée");return}
  if(userLocal){try{stories=JSON.parse(userLocal)||[]}catch{stories=[]}}
  else {
    const legacy=loadStories();
    if(legacy.length&&confirm(`Une bibliothèque locale contenant ${legacy.length} histoire(s) a été trouvée sur cet appareil. Veux-tu l'importer dans ce compte Supabase ?`))stories=legacy;
    else stories=[];
  }
  localStorage.setItem(`${STORAGE_KEY}.${user.id}`,JSON.stringify(stories));
  if(stories.length)await syncAllStories();else setSyncStatus("Compte prêt");
  renderAll();
}
async function onSignedIn(user){authUser=user;updateAccountButton();try{await loadStoriesForUser(user);hideModal("account-modal");toast("Connexion réussie.")}catch(err){console.error(err);toast("Impossible de charger la bibliothèque : "+(err.message||"erreur"));setSyncStatus("Erreur de chargement",true)}}
async function initApp(){
  renderAll();updateAccountButton();
  $("#account-button").addEventListener("click",showAccountPanel);
  $("#auth-switch").addEventListener("click",()=>showAuthMode(!isSigningUp));
  if(!supabaseReady){$("#auth-submit").disabled=true;$("#auth-message").textContent="Pour activer les comptes, configure d'abord supabase-config.js et exécute le fichier SQL fourni.";return}
  db.auth.onAuthStateChange((event,session)=>{
    if(event==="PASSWORD_RECOVERY"){
      isPasswordRecovery=true;showAuthMode(false);isPasswordRecovery=true;$("#auth-heading").textContent="Nouveau mot de passe";$("#auth-intro").textContent="Choisis un nouveau mot de passe pour ton compte.";$("#reset-password-wrap").hidden=false;$("#auth-password").hidden=true;$("#auth-password").required=false;$("#auth-email").required=false;$("label[for='auth-password']").hidden=true;$("#auth-submit").textContent="Enregistrer le mot de passe";showModal("account-modal");return;
    }
    if(event==="SIGNED_IN"&&session?.user){queueMicrotask(()=>onSignedIn(session.user))}
    if(event==="SIGNED_OUT"){
      authUser=null;stories=loadStories();currentStoryId=null;renderAll();updateAccountButton();
    }
  });
  const {data:{session}}=await db.auth.getSession();
  if(session?.user){await onSignedIn(session.user)}
  $("#auth-form").addEventListener("submit",async e=>{
    e.preventDefault();const email=$("#auth-email").value.trim(),password=$("#auth-password").value;
    const submit=$("#auth-submit");submit.disabled=true;$("#auth-message").textContent="Patiente un instant…";
    try{
      if(isPasswordRecovery){const next=$("#new-password").value;if(next.length<8)throw new Error("Le nouveau mot de passe doit contenir au moins 8 caractères.");const {error}=await db.auth.updateUser({password:next});if(error)throw error;isPasswordRecovery=false;$("#auth-message").textContent="Mot de passe modifié. Tu peux maintenant utiliser ton compte.";$("#reset-password-wrap").hidden=true;$("#auth-password").hidden=false;$("#auth-password").required=true;$("#auth-email").required=true;$("label[for='auth-password']").hidden=false;$("#auth-submit").textContent="Se connecter";return}
      if(isSigningUp){const displayName=$("#auth-display-name").value.trim();const {data,error}=await db.auth.signUp({email,password,options:{data:{display_name:displayName},emailRedirectTo:window.location.href}});if(error)throw error;if(data.session){$("#auth-message").textContent="Compte créé ! Chargement de ta bibliothèque…"}else{$("#auth-message").textContent="Compte créé ! Consulte ta boîte mail pour confirmer ton adresse avant de te connecter."}}
      else{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error}
    }catch(err){$("#auth-message").textContent=err.message||"Une erreur est survenue."}finally{submit.disabled=false}
  });
  $("#forgot-password").addEventListener("click",async()=>{const email=$("#auth-email").value.trim();if(!email){$("#auth-message").textContent="Saisis ton adresse e-mail avant de demander un lien.";return}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.href});$("#auth-message").textContent=error?error.message:"Un lien de réinitialisation vient d'être envoyé si cette adresse correspond à un compte."});
  $("#signout-button").addEventListener("click",async()=>{await queueCloudSave();const {error}=await db.auth.signOut();if(error)toast(error.message);else{hideModal("account-modal");toast("Déconnexion effectuée.")}});
  $("#delete-account-button").addEventListener("click",async()=>{
    if(!authUser)return;const confirmation=prompt("Pour confirmer la suppression définitive, écris SUPPRIMER :");if(confirmation!=="SUPPRIMER")return;
    const button=$("#delete-account-button");button.disabled=true;$("#account-message").textContent="Suppression du compte et de ses données…";
    try{const {data,error}=await db.functions.invoke("delete-account");if(error)throw error;localStorage.removeItem(`${STORAGE_KEY}.${authUser.id}`);await db.auth.signOut();hideModal("account-modal");toast("Ton compte et ses données ont été supprimés.")}
    catch(err){console.error(err);$("#account-message").textContent="La suppression n'a pas abouti. Vérifie que la fonction serveur delete-account est bien déployée. "+(err.message||"")}
    finally{button.disabled=false}
  });
}
