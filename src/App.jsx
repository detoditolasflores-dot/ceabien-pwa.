import React, { useEffect, useMemo, useState } from 'react'
import {
  Activity, Bell, CalendarDays, CheckCircle2, ChevronDown, ClipboardList,
  FileText, FolderOpen, LayoutDashboard, LogOut, Menu, MessageSquareText,
  Plus, Search, ShieldCheck, Smartphone, Users, Vote, X, Clock3, CircleAlert
} from 'lucide-react'
import { supabase, supabaseReady } from './supabase'

const nav = [
  ['Inicio', LayoutDashboard], ['Equipo', Users], ['Tareas', ClipboardList],
  ['Bitácora', Activity], ['Calendario', CalendarDays], ['Encuestas', Vote],
  ['Avisos', Bell], ['Directorio', Smartphone], ['Archivos', FolderOpen]
]

function Brand({small=false}) {
  return <div className="brand">
    <div className="brand-mark">C</div>
    {!small && <div><div className="brand-name">CEABIEN</div><div className="brand-sub">GESTIÓN INSTITUCIONAL</div></div>}
  </div>
}

function Auth({onLogin}) {
  const [mode,setMode] = useState('login')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [name,setName] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [info,setInfo] = useState('')

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setInfo('')
    try {
      if (!supabaseReady) throw new Error('Primero configura las variables de Supabase en el archivo .env.')
      if (mode === 'register') {
        const {data,error} = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { data: { nombre: name } }
        })
        if (error) throw error
        setInfo(data.session ? 'Solicitud recibida. Tu cuenta quedará pendiente de aprobación administrativa.' : 'Registro creado. Si la confirmación por correo está activada, revisa tu bandeja de entrada. Después podrás iniciar sesión cuando el administrador apruebe tu cuenta.')
        setMode('login')
      } else {
        const {data,error} = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
        if (error) throw error
        const {data:profile,error:profileError} = await supabase.from('perfiles').select('*').eq('id',data.user.id).single()
        if (profileError) throw profileError
        if (!profile.aprobado) { await supabase.auth.signOut(); throw new Error('Tu cuenta está pendiente de aprobación por el administrador.') }
        onLogin(data.user,profile)
      }
    } catch(err) { setError(err.message || 'No fue posible completar la operación.') }
    finally { setBusy(false) }
  }

  return <main className="auth-shell">
    <div className="auth-visual">
      <div className="visual-top"><Brand /></div>
      <div className="visual-copy">
        <div className="eyebrow">PLATAFORMA INSTITUCIONAL</div>
        <h1>Organización que<br/><em>inspira confianza.</em></h1>
        <p>Un espacio único para coordinar actividades, dar seguimiento a los compromisos y fortalecer el trabajo en equipo.</p>
        <div className="visual-rule"><span/></div>
        <div className="visual-foot">CEABIEN <span>·</span> SISTEMA DE GESTIÓN</div>
      </div>
      <div className="visual-watermark">C</div>
    </div>
    <div className="auth-panel">
      <div className="auth-mobile-brand"><Brand /></div>
      <div className="auth-card">
        <div className="eyebrow muted">{mode === 'login' ? 'ACCESO SEGURO' : 'INCORPORACIÓN AL EQUIPO'}</div>
        <h2>{mode === 'login' ? 'Bienvenido' : 'Crear cuenta'}</h2>
        <p className="muted">{mode === 'login' ? 'Ingresa tu correo y contraseña para acceder al espacio de trabajo.' : 'Registra tu nombre, correo y contraseña. El acceso requiere aprobación administrativa.'}</p>
        <form onSubmit={submit}>
          {mode === 'register' && <label>Nombre completo<input value={name} onChange={e=>setName(e.target.value)} placeholder="Nombre y apellidos" required /></label>}
          <label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" required /></label>
          <label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Ingresa tu contraseña" minLength="6" required /></label>
          {error && <div className="alert error">{error}</div>}
          {info && <div className="alert success">{info}</div>}
          <button className="primary-btn full" disabled={busy}>{busy ? 'Procesando…' : mode === 'login' ? 'Iniciar sesión' : 'Enviar solicitud'} <span>→</span></button>
        </form>
        <div className="auth-switch">{mode === 'login' ? '¿Aún no tienes cuenta?' : '¿Ya tienes una cuenta?'} <button onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setInfo('')}}>{mode==='login'?'Solicitar registro':'Iniciar sesión'}</button></div>
      </div>
      <div className="auth-legal">Acceso exclusivo para personal autorizado <span>•</span> CEABIEN</div>
    </div>
  </main>
}

function App() {
  const [session,setSession] = useState(null)
  const [profile,setProfile] = useState(null)
  const [active,setActive] = useState('Inicio')
  const [mobileMenu,setMobileMenu] = useState(false)
  const [tasks,setTasks] = useState([])
  const [notices,setNotices] = useState([])
  const [team,setTeam] = useState([])
  const [loading,setLoading] = useState(false)
  const [modal,setModal] = useState(false)
  const [toast,setToast] = useState('')
  const [taskForm,setTaskForm] = useState({titulo:'',descripcion:'',prioridad:'media',fecha_limite:''})

  useEffect(()=>{
    if (!supabaseReady) return
    supabase.auth.getSession().then(({data})=>{ if(data.session) loadUser(data.session.user) })
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,s)=>{ if(!s) {setSession(null);setProfile(null)} })
    return ()=>subscription.unsubscribe()
  },[])

  async function loadUser(user) {
    const {data,error} = await supabase.from('perfiles').select('*').eq('id',user.id).single()
    if (error || !data?.aprobado) { await supabase.auth.signOut(); setToast('Cuenta pendiente de aprobación o perfil no disponible.'); return }
    setSession(user); setProfile(data); refreshData()
  }

  async function refreshData() {
    setLoading(true)
    const [t,n,p] = await Promise.all([
      supabase.from('tareas').select('*, responsable:perfiles!tareas_responsable_id_fkey(nombre)').order('created_at',{ascending:false}).limit(100),
      supabase.from('avisos').select('*').order('created_at',{ascending:false}).limit(5),
      supabase.from('perfiles').select('*').order('orden_rotacion')
    ])
    setTasks(t.data||[]); setNotices(n.data||[]); setTeam(p.data||[]); setLoading(false)
  }

  async function logout(){ await supabase.auth.signOut(); setSession(null); setProfile(null) }
  async function createTask(e) {
    e.preventDefault()
    const {error} = await supabase.from('tareas').insert({...taskForm,creado_por:session.id,estado:'pendiente'})
    if(error) setToast(error.message); else {setModal(false);setTaskForm({titulo:'',descripcion:'',prioridad:'media',fecha_limite:''});refreshData();setToast('Tarea creada correctamente.')}
  }

  if (!session || !profile) return <Auth onLogin={(u,p)=>{setSession(u);setProfile(p);refreshData()}} />

  const pending = tasks.filter(t=>t.estado==='pendiente').length
  const inProgress = tasks.filter(t=>t.estado==='en_proceso').length
  const done = tasks.filter(t=>t.estado==='completada').length
  const isAdmin = profile.rol === 'admin'

  return <div className="app-layout">
    <aside className={`sidebar ${mobileMenu?'open':''}`}>
      <div className="sidebar-brand"><Brand /></div>
      <div className="side-label">ESPACIO DE TRABAJO</div>
      <nav>{nav.map(([label,Icon])=><button key={label} className={`nav-item ${active===label?'active':''}`} onClick={()=>{setActive(label);setMobileMenu(false)}}><Icon size={18}/><span>{label}</span>{label==='Avisos'&&notices.length>0&&<i/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="secure-note"><ShieldCheck size={16}/><span>Entorno privado<br/><b>Acceso protegido</b></span></div><button className="profile-mini" onClick={logout}><div className="avatar">{profile.nombre?.[0]||'U'}</div><div className="profile-text"><b>{profile.nombre}</b><small>{isAdmin?'Administrador':'Integrante'}</small></div><LogOut size={16}/></button></div>
    </aside>
    {mobileMenu&&<button className="scrim" onClick={()=>setMobileMenu(false)} aria-label="Cerrar menú"/>}
    <main className="main-area">
      <header className="topbar"><button className="mobile-toggle" onClick={()=>setMobileMenu(true)}><Menu/></button><div className="breadcrumb">CEABIEN <span>/</span> {active}</div><div className="top-actions"><span className="today">{new Intl.DateTimeFormat('es-MX',{dateStyle:'full'}).format(new Date())}</span><button className="icon-btn" onClick={()=>setActive('Avisos')}><Bell size={18}/></button><div className="top-avatar">{profile.nombre?.[0]||'U'}</div></div></header>
      <div className="content">
        {active==='Inicio' ? <>
          <div className="page-heading"><div><div className="eyebrow muted">PANEL INSTITUCIONAL</div><h1>Buenos días, {profile.nombre?.split(' ')[0]||'equipo'}.</h1><p>Este es el resumen de actividad de tu espacio de trabajo.</p></div><div className="heading-mark">CEABIEN <span>·</span> COORDINACIÓN</div></div>
          <section className="welcome-banner"><div><div className="eyebrow gold">VISIÓN GENERAL</div><h2>El trabajo coordinado<br/>construye resultados.</h2><p>Consulta compromisos, avances y novedades del equipo desde un solo lugar.</p></div><div className="banner-seal">C</div></section>
          <div className="section-title"><div><h3>Resumen de tareas</h3><p>Estado actual de los compromisos registrados</p></div><button className="text-btn" onClick={()=>setActive('Tareas')}>Ver todas <span>→</span></button></div>
          <div className="stats-grid"><Stat icon={ClipboardList} label="Pendientes" value={pending} tone="amber"/><Stat icon={Clock3} label="En proceso" value={inProgress} tone="blue"/><Stat icon={CheckCircle2} label="Completadas" value={done} tone="green"/><Stat icon={Users} label="Integrantes" value={team.filter(x=>x.aprobado).length} tone="slate"/></div>
          <div className="dashboard-grid"><section className="surface"><div className="surface-head"><div><h3>Actividad reciente</h3><p>Últimas tareas registradas</p></div><ClipboardList size={18}/></div>{tasks.slice(0,5).length?tasks.slice(0,5).map(t=><div className="task-row" key={t.id}><div className="task-dot"/><div className="task-info"><b>{t.titulo}</b><small>{t.responsable?.nombre||'Sin responsable asignado'}</small></div><StatePill state={t.estado}/></div>):<Empty text="Aún no hay tareas registradas."/>}</section><section className="surface"><div className="surface-head"><div><h3>Comunicados</h3><p>Información para el equipo</p></div><Bell size={18}/></div>{notices.length?notices.map(n=><div className="notice-row" key={n.id}><div className="notice-icon"><MessageSquareText size={16}/></div><div><b>{n.titulo}</b><small>{n.contenido}</small></div></div>):<Empty text="No hay comunicados recientes."/>}</section></div>
        </> : <ModulePage active={active} isAdmin={isAdmin} profile={profile} tasks={tasks} team={team} refresh={refreshData} setModal={setModal} setToast={setToast}/>}
      </div>
    </main>
    {modal&&<div className="modal-backdrop"><form className="modal" onSubmit={createTask}><div className="modal-head"><div><div className="eyebrow muted">NUEVO COMPROMISO</div><h2>Crear tarea</h2></div><button type="button" className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><label>Título<input required value={taskForm.titulo} onChange={e=>setTaskForm({...taskForm,titulo:e.target.value})}/></label><label>Descripción<textarea value={taskForm.descripcion} onChange={e=>setTaskForm({...taskForm,descripcion:e.target.value})}/></label><div className="form-row"><label>Prioridad<select value={taskForm.prioridad} onChange={e=>setTaskForm({...taskForm,prioridad:e.target.value})}><option value="baja">Baja</option><option value="media">Media</option><option value="alta">Alta</option></select></label><label>Fecha límite<input type="date" value={taskForm.fecha_limite} onChange={e=>setTaskForm({...taskForm,fecha_limite:e.target.value})}/></label></div><button className="primary-btn full">Guardar tarea <span>→</span></button></form></div>}
    {toast&&<div className="toast" onClick={()=>setToast('')}>{toast}</div>}
  </div>
}

function Stat({icon:Icon,label,value,tone}){return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19}/></div><div><div className="stat-value">{value}</div><div className="stat-label">{label}</div></div></div>}
function StatePill({state}){const map={pendiente:['Pendiente','pending'],en_proceso:['En proceso','progress'],completada:['Completada','done']};const [label,cls]=map[state]||map.pendiente;return <span className={`state-pill ${cls}`}>{label}</span>}
function Empty({text}){return <div className="empty-state">{text}</div>}

function ModulePage({active,isAdmin,profile,tasks,team,refresh,setModal,setToast}){
  const [filter,setFilter]=useState('todos')
  const [records,setRecords]=useState([])
  const [form,setForm]=useState({})
  const [show,setShow]=useState(false)
  const [search,setSearch]=useState('')
  useEffect(()=>{
    if(!supabaseReady)return
    const table={'Bitácora':'bitacora','Calendario':'calendario','Encuestas':'encuestas','Avisos':'avisos','Directorio':'contactos','Archivos':'archivos','Equipo':'perfiles'}[active]
    if(!table)return
    let q=supabase.from(table).select('*').order('created_at',{ascending:false}).limit(100)
    if(active==='Equipo') q=supabase.from(table).select('*').order('orden_rotacion')
    q.then(({data,error})=>{if(error)setToast(error.message);else setRecords(data||[])})
  },[active,show])
  const cfg={
    'Equipo':['Equipo CEABIEN','Integrantes y solicitudes de acceso','Gestiona los perfiles y autorizaciones.'],
    'Tareas':['Tareas y pendientes','Compromisos del equipo','Consulta y actualiza el avance de las tareas.'],
    'Bitácora':['Bitácora de actividades','Registro de jornada','Documenta avances, visitas y actividades realizadas.'],
    'Calendario':['Calendario institucional','Agenda compartida','Reuniones, visitas, tareas y fechas importantes.'],
    'Encuestas':['Encuestas y votaciones','Participación del equipo','Consulta y registra opiniones del equipo.'],
    'Avisos':['Avisos y comunicados','Información institucional','Publicaciones y recordatorios para el personal.'],
    'Directorio':['Directorio de contactos','Contactos clave','Consulta teléfonos y datos de colaboradores.'],
    'Archivos':['Centro documental','Recursos compartidos','Formatos, documentos y referencias de uso diario.']
  }[active]||['Módulo','CEABIEN','']
  const canCreate=isAdmin || ['Bitácora'].includes(active)
  const addLabel={ 'Bitácora':'Registrar actividad','Calendario':'Agregar evento','Encuestas':'Crear encuesta','Avisos':'Publicar aviso','Directorio':'Agregar contacto','Archivos':'Agregar recurso'}[active]||'Agregar'
  const tableMap={'Bitácora':'bitacora','Calendario':'calendario','Encuestas':'encuestas','Avisos':'avisos','Directorio':'contactos','Archivos':'archivos'}
  async function save(e){
    e.preventDefault()
    const table=tableMap[active]
    const payload={...form,creado_por:profile.id}
    if(active==='Bitácora') payload.usuario_id=profile.id
    const {error}=await supabase.from(table).insert(payload)
    if(error)setToast(error.message);else{setShow(false);setForm({});setToast('Registro guardado.');const {data}=await supabase.from(table).select('*').order('created_at',{ascending:false}).limit(100);setRecords(data||[])}
  }
  if(active==='Tareas') return <div className="module-view"><div className="page-heading"><div><div className="eyebrow muted">GESTIÓN OPERATIVA</div><h1>{cfg[0]}</h1><p>{cfg[1]}</p></div>{isAdmin&&<button className="primary-btn" onClick={()=>setModal(true)}><Plus size={17}/> Nueva tarea</button>}</div><div className="surface table-surface"><div className="filter-bar"><div className="searchbox"><Search size={16}/><input placeholder="Buscar tareas..." value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todos los estados</option><option value="pendiente">Pendientes</option><option value="en_proceso">En proceso</option><option value="completada">Completadas</option></select></div><div className="table-wrap"><table><thead><tr><th>TAREA</th><th>RESPONSABLE</th><th>PRIORIDAD</th><th>FECHA LÍMITE</th><th>ESTADO</th></tr></thead><tbody>{tasks.filter(t=>(filter==='todos'||t.estado===filter)&&t.titulo.toLowerCase().includes(search.toLowerCase())).map(t=><tr key={t.id}><td><b>{t.titulo}</b><small>{t.descripcion}</small></td><td>{t.responsable?.nombre||'—'}</td><td><span className={`priority ${t.prioridad}`}>{t.prioridad}</span></td><td>{t.fecha_limite||'—'}</td><td><StatePill state={t.estado}/></td></tr>)}</tbody></table>{!tasks.length&&<Empty text="No hay tareas para mostrar."/ >}</div></div></div>
  return <div className="module-view"><div className="page-heading"><div><div className="eyebrow muted">CEABIEN · GESTIÓN</div><h1>{cfg[0]}</h1><p>{cfg[2]}</p></div>{canCreate&&active!=='Equipo'&&<button className="primary-btn" onClick={()=>setShow(true)}><Plus size={17}/>{addLabel}</button>}</div>
    {active==='Equipo'&&<div className="surface table-surface"><div className="surface-head"><div><h3>Integrantes registrados</h3><p>Administra el acceso a la plataforma</p></div><Users size={18}/></div>{records.map(p=><div className="team-row" key={p.id}><div className="avatar">{p.nombre?.[0]||'U'}</div><div className="task-info"><b>{p.nombre}</b><small>{p.correo || p.celular || 'Sin correo'} · {p.rol}</small></div>{p.aprobado?<span className="state-pill done">Aprobado</span>:<button className="small-btn" onClick={async()=>{const {error}=await supabase.from('perfiles').update({aprobado:true}).eq('id',p.id);if(error)setToast(error.message);else{setToast('Integrante aprobado.');const {data}=await supabase.from('perfiles').select('*').order('orden_rotacion');setRecords(data||[])}}}>Aprobar</button>}</div>)}</div>}
    {active!=='Equipo'&&<div className="record-grid">{records.map(r=><article className="record-card" key={r.id}><div className="record-top"><span className="eyebrow muted">{active.toUpperCase()}</span><span className="record-date">{r.fecha||r.fecha_inicio||r.created_at?.slice(0,10)||''}</span></div><h3>{r.titulo||r.pregunta||r.nombre||r.actividad||'Registro'}</h3><p>{r.contenido||r.descripcion||r.notas||r.telefono||''}</p>{active==='Encuestas'&&<small>{r.fecha_cierre?`Cierra: ${r.fecha_cierre}`:'Encuesta institucional'}</small>}</article>)}{!records.length&&<div className="surface"><Empty text="Todavía no hay registros en esta sección."/></div>}</div>}
    {show&&<div className="modal-backdrop"><form className="modal" onSubmit={save}><div className="modal-head"><div><div className="eyebrow muted">CEABIEN</div><h2>{addLabel}</h2></div><button type="button" className="icon-btn" onClick={()=>setShow(false)}><X/></button></div>{active==='Bitácora'&&<><label>Actividad<input required onChange={e=>setForm({...form,actividad:e.target.value})}/></label><label>Notas<textarea onChange={e=>setForm({...form,notas:e.target.value})}/></label><label>Fecha<input type="date" required onChange={e=>setForm({...form,fecha:e.target.value})}/></label></>}
    {active==='Calendario'&&<><label>Título<input required onChange={e=>setForm({...form,titulo:e.target.value})}/></label><label>Descripción<textarea onChange={e=>setForm({...form,descripcion:e.target.value})}/></label><div className="form-row"><label>Tipo<select onChange={e=>setForm({...form,tipo:e.target.value})}><option value="reunion">Reunión</option><option value="visita">Visita</option><option value="fecha_importante">Fecha importante</option></select></label><label>Fecha y hora<input type="datetime-local" required onChange={e=>setForm({...form,fecha_inicio:e.target.value})}/></label></div></>}
    {active==='Encuestas'&&<><label>Pregunta<input required onChange={e=>setForm({...form,pregunta:e.target.value})}/></label><label>Descripción<textarea onChange={e=>setForm({...form,descripcion:e.target.value})}/></label><label>Opciones (una por línea)<textarea required placeholder={'Opción 1\\nOpción 2'} onChange={e=>setForm({...form,opciones:e.target.value.split('\\n').filter(Boolean)})}/></label><label>Fecha de cierre<input type="date" onChange={e=>setForm({...form,fecha_cierre:e.target.value})}/></label></>}
    {active==='Avisos'&&<><label>Título<input required onChange={e=>setForm({...form,titulo:e.target.value})}/></label><label>Comunicado<textarea required onChange={e=>setForm({...form,contenido:e.target.value})}/></label></>}
    {active==='Directorio'&&<><label>Nombre<input required onChange={e=>setForm({...form,nombre:e.target.value})}/></label><label>Teléfono<input onChange={e=>setForm({...form,telefono:e.target.value})}/></label><label>Cargo / institución<input onChange={e=>setForm({...form,cargo:e.target.value})}/></label><label>Correo<input onChange={e=>setForm({...form,correo:e.target.value})}/></label></>}
    {active==='Archivos'&&<><label>Nombre del recurso<input required onChange={e=>setForm({...form,nombre:e.target.value})}/></label><label>Descripción<input onChange={e=>setForm({...form,descripcion:e.target.value})}/></label><label>Enlace del documento<input type="url" required onChange={e=>setForm({...form,archivo_url:e.target.value})}/></label><label>Categoría<input onChange={e=>setForm({...form,categoria:e.target.value})}/></label></>}
    <button className="primary-btn full">Guardar <span>→</span></button></form></div>}
  </div>
}
export default App
