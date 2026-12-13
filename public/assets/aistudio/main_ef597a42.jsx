import React,{useMemo,useState} from "react";
import{createRoot}from"react-dom/client";
import{Heart,Bookmark,MessageCircle,Plus,Search,Camera,Send}from"lucide-react";
import"./style.css";
const seed=[
{id:1,user:"Maya Lin",handle:"maya_lens",image:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=1200&q=85",caption:"The city gets quieter when the rain starts. ✨ #streetphotography",place:"Seattle, Washington",likes:184,comments:["The colors are unreal."],liked:false,saved:false},
{id:2,user:"Arjun Deshmukh",handle:"arjun_frames",image:"https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1200&q=85",caption:"A little reminder to take the longer road home. #landscape",place:"Pune, India",likes:326,comments:[],liked:false,saved:false},
{id:3,user:"Elena Vance",handle:"elena_raw",image:"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=1200&q=85",caption:"First light over the ridge. #landscapephotography",place:"Rocky Mountains",likes:512,comments:[],liked:false,saved:false}
];
function App(){
const[posts,setPosts]=useState(()=>{try{return JSON.parse(localStorage.getItem("shadow_magic_posts"))||seed}catch{return seed}});
const[q,setQ]=useState(""),[caption,setCaption]=useState(""),[photo,setPhoto]=useState(""),[comment,setComment]=useState({}),[expanded,setExpanded]=useState(null);
const filtered=useMemo(()=>posts.filter(p=>(p.caption+" "+p.user+" "+p.place).toLowerCase().includes(q.toLowerCase())),[posts,q]);
function update(next){setPosts(next);localStorage.setItem("shadow_magic_posts",JSON.stringify(next))}
function addPost(){if(!photo.trim()||!caption.trim())return;update([{id:Date.now(),user:"Photographer",handle:"your_profile",image:photo,caption,place:"Your location",likes:0,comments:[],liked:false,saved:false},...posts]);setPhoto("");setCaption("")}
return <div className="app"><header><a className="brand">shadow_magic<span>.</span></a><div className="search"><Search size={18}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search photographers, places, tags..."/></div><button className="new" onClick={()=>document.getElementById("composer").scrollIntoView({behavior:"smooth"})}><Plus size={17}/> Create post</button></header>
<main><section className="intro"><small>THE PHOTOGRAPHY COMMUNITY</small><h1>Moments worth <em>keeping.</em></h1><p>See the world through a different lens.</p></section>
<section className="people"><h2>Photographers to follow</h2><div className="people-row"><span>Maya Lin · @maya_lens</span><span>Arjun Deshmukh · @arjun_frames</span><span>Elena Vance · @elena_raw</span><span>Kenji Takahashi · @kenji_35mm</span></div></section>
<div className="feed-title"><h2>Latest frames</h2><span>{filtered.length} photographs</span></div>
<div className="feed">{filtered.map(p=><article className="post" key={p.id}><div className="author"><b>{p.user}</b><span>@{p.handle} · {p.place}</span></div><img className="photo" src={p.image} alt={p.caption}/><div className="actions"><button onClick={()=>update(posts.map(x=>x.id===p.id?{...x,liked:!x.liked,likes:x.likes+(x.liked?-1:1)}:x))} className={p.liked?"liked":""}><Heart fill={p.liked?"currentColor":"none"}/></button><button onClick={()=>setExpanded(expanded===p.id?null:p.id)}><MessageCircle/></button><button onClick={()=>update(posts.map(x=>x.id===p.id?{...x,saved:!x.saved}:x))} className={p.saved?"liked":""}><Bookmark fill={p.saved?"currentColor":"none"}/></button></div><b>{p.likes.toLocaleString()} likes</b><p><strong>@{p.handle}</strong> {p.caption}</p>{expanded===p.id&&<div className="comments">{p.comments.map((c,i)=><p key={i}>{c}</p>)}<div className="comment-input"><input value={comment[p.id]||""} onChange={e=>setComment({...comment,[p.id]:e.target.value})} placeholder="Add a comment..."/><button onClick={()=>{const v=(comment[p.id]||"").trim();if(v){update(posts.map(x=>x.id===p.id?{...x,comments:[...x.comments,v]}:x));setComment({...comment,[p.id]:""})}}}><Send size={16}/></button></div></div>}</article>)}</div>
<section id="composer" className="composer"><h2><Camera size={19}/> Share a frame</h2><input value={photo} onChange={e=>setPhoto(e.target.value)} placeholder="Photo URL (https://...)"/><textarea value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Tell the story behind this frame..."/><button className="new" onClick={addPost}>Publish photo</button></section>
</main></div>}
createRoot(document.getElementById("root")).render(<App/>);
