// ==========================================================
// CONFIGURACIÓN DE SUPABASE (PEGA AQUÍ TUS CREDENCIALES)
// ==========================================================
const SUPABASE_URL = 'https://hhrsgwmtbpvmdbiktcwv.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_qRRYfrkPtvFhz_UNAC_UhQ_Mo2SRr9o';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let myProfile = null;
let teamProfiles = [];
let inventarioCache = [];
let aseoCache = [];
let authMode = 'login';

const DEFAULT_AVATAR = 'https://cdn-icons-png.flaticon.com/512/149/149071.png';

// ==========================================================
// INICIALIZACIÓN, LOGIN Y REGISTRO CON APROBACIÓN
// ==========================================================
document.addEventListener('DOMContentLoaded', async () => {
  lucide.createIcons();
  setupNavigation();
  setupForms();

  const { data: { session } } = await db.auth.getSession();
  if (session) {
    currentUser = session.user;
    await initApp();
  }
});

function switchAuthMode(mode) {
  authMode = mode;
  document.getElementById('signup-name-group').classList.toggle('hidden', mode !== 'signup');
  document.getElementById('btn-login').textContent = mode === 'signup' ? 'Solicitar Acceso' : 'Iniciar Sesión';
  document.getElementById('btn-tab-login').className = mode === 'login' ? 'btn btn-primary btn-block' : 'btn btn-outline btn-block';
  document.getElementById('btn-tab-signup').className = mode === 'signup' ? 'btn btn-primary btn-block' : 'btn btn-outline btn-block';
  document.getElementById('login-error').classList.add('hidden');
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const nombre = document.getElementById('signup-nombre').value.trim();
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');

  if (authMode === 'signup') {
    if (!nombre) {
      errEl.textContent = 'Escribe tu nombre completo para registrarte.';
      errEl.classList.remove('hidden');
      return;
    }
    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: { data: { nombre } }
    });
    if (error) {
      errEl.textContent = error.message;
      errEl.classList.remove('hidden');
      return;
    }
    currentUser = data.user;
    await initApp();
  } else {
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) {
      errEl.textContent = 'Correo o contraseña incorrectos.';
      errEl.classList.remove('hidden');
      return;
    }
    currentUser = data.user;
    await initApp();
  }
});

async function logout() {
  await db.auth.signOut();
  location.reload();
}

async function initApp() {
  const { data: perfil } = await db.from('perfiles').select('*').eq('id', currentUser.id).single();

  if (!perfil || !perfil.aprobado) {
    document.getElementById('login-form').classList.add('hidden');
    document.getElementById('auth-tabs').classList.add('hidden');
    document.getElementById('pending-approval-box').classList.remove('hidden');
    return;
  }

  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app-container').classList.remove('hidden');
  await loadAllData();
}

async function loadAllData() {
  await loadProfiles();
  await Promise.all([
    loadAnuncios(),
    loadAseo(),
    loadDeudasAseo(),
    loadPeriodicas(),
    loadInventario(),
    loadNoComprar(),
    loadCajaChica(),
    loadRecreatividad(),
    loadDiasLibres()
  ]);
  lucide.createIcons();
}

// ==========================================================
// NAVEGACIÓN Y MODALES
// ==========================================================
function setupNavigation() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.target).classList.add('active');
    });
  });
}

function openModal(id) { document.getElementById(id).classList.remove('hidden'); }
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

// ==========================================================
// PERFILES, SOLICITUDES ADMIN, ORGANIGRAMA Y CUMPLEAÑOS
// ==========================================================
async function loadProfiles() {
  const { data } = await db.from('perfiles').select('*').order('orden_rotacion');
  const allProfiles = data || [];

  teamProfiles = allProfiles.filter(p => p.aprobado === true);
  const pendientes = allProfiles.filter(p => p.aprobado === false);

  myProfile = teamProfiles.find(p => p.id === currentUser.id);

  if (myProfile) {
    document.getElementById('header-name').textContent = myProfile.nombre;
    document.getElementById('header-avatar').src = myProfile.foto_url || DEFAULT_AVATAR;
    const badge = document.getElementById('header-role-badge');
    badge.textContent = myProfile.rol === 'admin' ? 'Administrador' : 'Miembro';
    if (myProfile.rol === 'admin') badge.classList.add('admin');
  }

  const adminCard = document.getElementById('admin-solicitudes-card');
  if (myProfile?.rol === 'admin' && pendientes.length > 0) {
    adminCard.classList.remove('hidden');
    document.getElementById('solicitudes-list').innerHTML = pendientes.map(p => `
      <div class="list-item">
        <div class="item-main">
          <strong>${p.nombre}</strong>
          <span>${p.email}</span>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn-sm btn-success" onclick="aprobarUsuario('${p.id}')">Aceptar</button>
          <button class="btn-sm btn-danger-outline" onclick="rechazarUsuario('${p.id}')">Rechazar</button>
        </div>
      </div>
    `).join('');
  } else if (adminCard) {
    adminCard.classList.add('hidden');
  }

  const selectIds = ['sust-cubridor-select', 'aseo-usuario-select', 'caja-usuario-select', 'recre-usuario-select', 'dl-usuario-select'];
  selectIds.forEach(sId => {
    const sel = document.getElementById(sId);
    if (!sel) return;
    sel.innerHTML = teamProfiles.map(p => `<option value="${p.id}">${p.nombre}</option>`).join('');
    if (myProfile) sel.value = myProfile.id;
  });

  renderAsistencia();
  renderOrganigrama();
  checkBirthdays();
}

async function aprobarUsuario(id) {
  await db.from('perfiles').update({ aprobado: true }).eq('id', id);
  await loadProfiles();
}

async function rechazarUsuario(id) {
  if (!confirm('¿Rechazar y eliminar esta solicitud?')) return;
  await db.from('perfiles').delete().eq('id', id);
  await loadProfiles();
}

function getProfileName(id) {
  const p = teamProfiles.find(x => x.id === id);
  return p ? p.nombre : 'Sin asignar';
}

function renderOrganigrama() {
  const grid = document.getElementById('organigrama-grid');
  grid.innerHTML = teamProfiles.map(p => `
    <div class="org-card" onclick="showProfileDetail('${p.id}')">
      <img src="${p.foto_url || DEFAULT_AVATAR}" alt="${p.nombre}" />
      <h3>${p.nombre}</h3>
      <p>${p.puesto || 'Integrante'}</p>
      <span style="font-size:0.75rem;color:var(--text-muted)">Nivel: ${p.nivel || 'N/A'}</span>
    </div>
  `).join('');
}

function showProfileDetail(id) {
  const p = teamProfiles.find(x => x.id === id);
  if (!p) return;
  const canEdit = (myProfile?.rol === 'admin' || myProfile?.id === p.id);

  document.getElementById('perfil-detalle-content').innerHTML = `
    <div style="text-align:center;margin-bottom:16px;">
      <img src="${p.foto_url || DEFAULT_AVATAR}" style="width:84px;height:84px;border-radius:50%;object-fit:cover;margin-bottom:8px;" />
      <h3>${p.nombre}</h3>
      <span class="badge-role ${p.rol === 'admin' ? 'admin' : ''}">${p.puesto || 'Equipo'} · ${p.rol}</span>
    </div>
    <div class="ficha-row"><span>NUE</span><strong>${p.nue || '—'}</strong></div>
    <div class="ficha-row"><span>NUP</span><strong>${p.nup || '—'}</strong></div>
    <div class="ficha-row"><span>Nivel</span><strong>${p.nivel || '—'}</strong></div>
    <div class="ficha-row"><span>Puesto</span><strong>${p.puesto || '—'}</strong></div>
    <div class="ficha-row"><span>Teléfono</span><strong>${p.telefono || '—'}</strong></div>
    <div class="ficha-row"><span>Tel. Emergencia</span><strong style="color:var(--danger)">${p.emergencia_tel || '—'}</strong></div>
    <div class="ficha-row"><span>Dirección</span><strong>${p.direccion || '—'}</strong></div>
    <div class="ficha-row"><span>Gustos / Café</span><strong>${p.gustos_comida || '—'}</strong></div>
    <div class="ficha-row"><span>Alergias</span><strong>${p.alergias || 'Ninguna'}</strong></div>
    ${canEdit ? `<button class="btn btn-primary btn-block" style="margin-top:16px;" onclick="openEditProfile('${p.id}')">Editar Ficha</button>` : ''}
  `;
  openModal('modal-perfil-detalle');
}

function openMyProfileModal() {
  if (myProfile) showProfileDetail(myProfile.id);
}

function openEditProfile(id) {
  closeModal('modal-perfil-detalle');
  const p = teamProfiles.find(x => x.id === id);
  document.getElementById('edit-perfil-id').value = p.id;
  document.getElementById('edit-nombre').value = p.nombre || '';
  document.getElementById('edit-puesto').value = p.puesto || '';
  document.getElementById('edit-nivel').value = p.nivel || '';
  document.getElementById('edit-nue').value = p.nue || '';
  document.getElementById('edit-nup').value = p.nup || '';
  document.getElementById('edit-telefono').value = p.telefono || '';
  document.getElementById('edit-emergencia').value = p.emergencia_tel || '';
  document.getElementById('edit-direccion').value = p.direccion || '';
  document.getElementById('edit-cumple').value = p.fecha_cumple || '';
  document.getElementById('edit-gustos').value = p.gustos_comida || '';
  document.getElementById('edit-alergias').value = p.alergias || '';
  openModal('modal-editar-perfil');
}

// ==========================================================
// ASISTENCIA "VOY / NO VOY"
// ==========================================================
async function setMyStatus(status) {
  const today = new Date().toISOString().split('T')[0];
  await db.from('perfiles').update({ estatus_hoy: status, estatus_fecha: today }).eq('id', myProfile.id);
  await loadProfiles();
}

function renderAsistencia() {
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('asistencia-list').innerHTML = teamProfiles.map(p => {
    const st = (p.estatus_fecha === today) ? p.estatus_hoy : 'Sin confirmar';
    return `<div class="member-status-pill"><strong>${p.nombre.split(' ')[0]}</strong><br/><span>${st}</span></div>`;
  }).join('');
}

// ==========================================================
// ROL DE ASEO + SUSTITUCIÓN Y RECUPERACIÓN
// ==========================================================
async function loadAseo() {
  const { data } = await db.from('rol_aseo').select('*').order('fecha', { ascending: true });
  aseoCache = data || [];
  const box = document.getElementById('aseo-list');

  if (aseoCache.length === 0) {
    box.innerHTML = `<p class="hint-text">No hay turnos programados. Usa "+ Programar" para asignar.</p>`;
    return;
  }

  box.innerHTML = aseoCache.map(t => {
    const respName = t.estado === 'sustituido'
      ? `${getProfileName(t.sustituto_id)} (cubre a ${getProfileName(t.asignado_id)})`
      : getProfileName(t.asignado_id);

    const isDone = t.estado === 'completado';
    return `
      <div class="list-item">
        <div class="item-main">
          <strong>${t.fecha} · ${respName}</strong>
          <span>${t.zona} · Estado: <b>${t.estado.toUpperCase()}</b></span>
        </div>
        <div style="display:flex;gap:6px;">
          ${!isDone ? `<button class="btn-sm btn-success" onclick="completeAseo(${t.id})">✓ Listo</button>` : ''}
          ${t.estado === 'pendiente' ? `<button class="btn-sm btn-outline" onclick="openSustituirModal(${t.id}, '${t.asignado_id}', '${t.fecha}')">Faltó</button>` : ''}
          ${myProfile?.rol === 'admin' ? `<button class="btn-sm btn-danger-outline" onclick="deleteRecord('rol_aseo', ${t.id}, loadAseo)">✕</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function completeAseo(id) {
  await db.from('rol_aseo').update({ estado: 'completado' }).eq('id', id);
  await loadAseo();
}

function openSustituirModal(aseoId, deudorId, fecha) {
  document.getElementById('sust-aseo-id').value = aseoId;
  document.getElementById('sust-deudor-id').value = deudorId;
  document.getElementById('sust-fecha').value = fecha;
  openModal('modal-sustituir-aseo');
}

async function loadDeudasAseo() {
  const { data } = await db.from('deudas_aseo').select('*').eq('recuperado', false);
  const box = document.getElementById('deudas-aseo-box');
  const list = document.getElementById('deudas-aseo-list');

  if (!data || data.length === 0) {
    box.classList.add('hidden');
    return;
  }

  box.classList.remove('hidden');
  list.innerHTML = data.map(d => `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:0.84rem;">
      <span><strong>${getProfileName(d.deudor_id)}</strong> debe 1 turno a ${getProfileName(d.cubierto_por_id)} (${d.fecha_falta})</span>
      <button class="btn-sm btn-primary" onclick="markDeudaRecuperada(${d.id})">Ya repuso</button>
    </div>
  `).join('');
}

async function markDeudaRecuperada(id) {
  const today = new Date().toISOString().split('T')[0];
  await db.from('deudas_aseo').update({ recuperado: true, fecha_recuperacion: today }).eq('id', id);
  await loadDeudasAseo();
}

// ==========================================================
// TAREAS PERIÓDICAS ("ÚLTIMA VEZ QUE SE HIZO")
// ==========================================================
async function loadPeriodicas() {
  const { data } = await db.from('tareas_periodicas').select('*').order('ultima_fecha');
  document.getElementById('periodicas-list').innerHTML = (data || []).map(t => {
    const diffDays = Math.floor((new Date() - new Date(t.ultima_fecha)) / (1000 * 60 * 60 * 24));
    return `
      <div class="list-item">
        <div class="item-main">
          <strong>${t.tarea}</strong>
          <span>Hace ${diffDays} días (${t.ultima_fecha})</span>
        </div>
        <button class="btn-sm btn-outline" onclick="resetPeriodica(${t.id})">Hecho hoy</button>
      </div>
    `;
  }).join('');
}

async function resetPeriodica(id) {
  const today = new Date().toISOString().split('T')[0];
  await db.from('tareas_periodicas').update({ ultima_fecha: today, hecho_por: myProfile.id }).eq('id', id);
  await loadPeriodicas();
}

// ==========================================================
// INVENTARIO LIMPIEZA, DESPENSA Y NO COMPRAR MÁS
// ==========================================================
async function loadInventario() {
  const { data } = await db.from('inventario').select('*').order('producto');
  inventarioCache = data || [];

  const renderCat = (cat, elId) => {
    const items = inventarioCache.filter(i => i.categoria === cat);
    document.getElementById(elId).innerHTML = items.map(i => {
      const isLow = i.cantidad_actual <= i.stock_minimo;
      return `
        <div class="inv-row ${isLow ? 'low-stock' : ''}">
          <div class="item-main">
            <strong>${i.producto} ${isLow ? '⚠️ Por comprar' : ''}</strong>
            <span>Mínimo: ${i.stock_minimo} ${i.unidad} · Ref: $${i.ultimo_precio}</span>
          </div>
          <div class="qty-controls">
            <button class="qty-btn" onclick="updateQty(${i.id}, ${i.cantidad_actual - 1})">-</button>
            <strong>${i.cantidad_actual}</strong>
            <button class="qty-btn" onclick="updateQty(${i.id}, ${i.cantidad_actual + 1})">+</button>
          </div>
        </div>
      `;
    }).join('');
  };

  renderCat('limpieza', 'inv-limpieza-list');
  renderCat('despensa', 'inv-despensa-list');
}

async function updateQty(id, newQty) {
  if (newQty < 0) return;
  await db.from('inventario').update({ cantidad_actual: newQty }).eq('id', id);
  await loadInventario();
}

function openAddInventoryModal(cat) {
  document.getElementById('inv-categoria').value = cat;
  openModal('modal-inventario');
}

async function loadNoComprar() {
  const { data } = await db.from('no_comprar').select('*').order('created_at', { ascending: false });
  document.getElementById('no-comprar-list').innerHTML = (data || []).map(n => `
    <div class="list-item">
      <div class="item-main">
        <strong>🚫 ${n.producto_marca}</strong>
        <span>${n.motivo}</span>
      </div>
      ${myProfile?.rol === 'admin' ? `<button class="btn-sm btn-danger-outline" onclick="deleteRecord('no_comprar', ${n.id}, loadNoComprar)">✕</button>` : ''}
    </div>
  `).join('');
}

// ==========================================================
// CAJA CHICA Y COOPERACHA
// ==========================================================
function openCajaModal(tipo) {
  document.getElementById('caja-tipo').value = tipo;
  document.getElementById('modal-caja-title').textContent = tipo === 'aportacion' ? 'Registrar Cooperacha (+)' : 'Registrar Compra / Gasto (-)';
  document.getElementById('caja-usuario-label').textContent = tipo === 'aportacion' ? '¿Quién cooperó?' : '¿Quién realizó la compra?';
  document.getElementById('caja-ticket-group').style.display = tipo === 'gasto' ? 'block' : 'none';
  openModal('modal-caja');
}

async function loadCajaChica() {
  const { data } = await db.from('caja_chica').select('*').order('fecha', { ascending: false });
  const movs = data || [];

  let saldo = 0;
  const aportesPorPersona = {};
  teamProfiles.forEach(p => aportesPorPersona[p.id] = 0);

  movs.forEach(m => {
    const val = parseFloat(m.monto);
    if (m.tipo === 'aportacion') {
      saldo += val;
      if (aportesPorPersona[m.usuario_id] !== undefined) aportesPorPersona[m.usuario_id] += val;
    } else {
      saldo -= val;
    }
  });

  document.getElementById('caja-saldo').textContent = `$${saldo.toFixed(2)}`;

  document.getElementById('cooperacha-resumen').innerHTML = teamProfiles.map(p => `
    <div class="coop-card">
      <span>${p.nombre.split(' ')[0]}</span>
      <strong>$${(aportesPorPersona[p.id] || 0).toFixed(2)}</strong>
    </div>
  `).join('');

  document.getElementById('caja-movimientos').innerHTML = movs.map(m => {
    const isPlus = m.tipo === 'aportacion';
    return `
      <div class="list-item">
        <div class="item-main">
          <strong>${isPlus ? '➕' : '➖'} ${m.concepto}</strong>
          <span>${getProfileName(m.usuario_id)} · ${m.fecha} ${m.ticket_url ? `<a href="${m.ticket_url}" target="_blank">[Ver Ticket]</a>` : ''}</span>
        </div>
        <div style="text-align:right;">
          <strong style="color:${isPlus ? 'var(--success)' : 'var(--danger)'}">
            ${isPlus ? '+' : '-'}$${parseFloat(m.monto).toFixed(2)}
          </strong>
          ${myProfile?.rol === 'admin' ? `<br/><button class="btn-sm btn-danger-outline" onclick="deleteRecord('caja_chica', ${m.id}, loadCajaChica)">Borrar</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

// ==========================================================
// RECREATIVIDAD, PROPUESTAS Y LO MEJOR DEL MES
// ==========================================================
async function loadRecreatividad() {
  const { data: turnos } = await db.from('recreatividad_turnos').select('*').order('semana_inicio');
  document.getElementById('recre-turnos-list').innerHTML = (turnos || []).map(t => `
    <div class="list-item">
      <div class="item-main">
        <strong>🎉 ${t.actividad}</strong>
        <span>Organiza: ${getProfileName(t.organizador_id)} · Fecha: ${t.semana_inicio}</span>
      </div>
      ${myProfile?.rol === 'admin' ? `<button class="btn-sm btn-danger-outline" onclick="deleteRecord('recreatividad_turnos', ${t.id}, loadRecreatividad)">✕</button>` : ''}
    </div>
  `).join('');

  const { data: props } = await db.from('recreatividad_propuestas').select('*').order('created_at', { ascending: false });
  document.getElementById('propuestas-list').innerHTML = (props || []).map(pr => {
    const votos = pr.votos || [];
    const yaVote = votos.includes(myProfile?.id);
    return `
      <div class="list-item">
        <div class="item-main">
          <strong>${pr.titulo}</strong>
          <span>${pr.descripcion || ''} · Por ${getProfileName(pr.autor_id)}</span>
        </div>
        <button class="btn-sm ${yaVote ? 'btn-primary' : 'btn-outline'}" onclick="toggleVote(${pr.id}, ${JSON.stringify(votos).replace(/"/g, '&quot;')})">
          👍 ${votos.length}
        </button>
      </div>
    `;
  }).join('');

  const { data: mejores } = await db.from('mejor_del_mes').select('*').order('created_at', { ascending: false });
  document.getElementById('mejor-mes-list').innerHTML = (mejores || []).map(m => `
    <div class="list-item">
      <div class="item-main">
        <strong>🏆 ${m.mes_anio} · ${m.categoria}</strong>
        <span>${m.descripcion}</span>
      </div>
    </div>
  `).join('');
}

async function toggleVote(id, currentVotes) {
  const uid = myProfile.id;
  const updated = currentVotes.includes(uid)
    ? currentVotes.filter(x => x !== uid)
    : [...currentVotes, uid];
  await db.from('recreatividad_propuestas').update({ votos: updated }).eq('id', id);
  await loadRecreatividad();
}

// ==========================================================
// ANUNCIOS, CUMPLEAÑOS Y DÍAS LIBRES
// ==========================================================
async function loadAnuncios() {
  const { data } = await db.from('anuncios').select('*').order('created_at', { ascending: false });
  document.getElementById('anuncios-list').innerHTML = (data || []).map(a => `
    <div class="list-item ${a.importante ? 'important' : ''}">
      <div class="item-main">
        <strong>${a.importante ? '📌 ' : ''}${a.titulo}</strong>
        <span>${a.mensaje}</span>
      </div>
      ${myProfile?.rol === 'admin' ? `<button class="btn-sm btn-danger-outline" onclick="deleteRecord('anuncios', ${a.id}, loadAnuncios)">✕</button>` : ''}
    </div>
  `).join('');
}

function checkBirthdays() {
  const today = new Date();
  const upcoming = teamProfiles.filter(p => {
    if (!p.fecha_cumple) return false;
    const [, m, d] = p.fecha_cumple.split('-').map(Number);
    const bday = new Date(today.getFullYear(), m - 1, d);
    const diff = Math.ceil((bday - today) / (1000 * 60 * 60 * 24));
    return diff >= 0 && diff <= 7;
  });

  const banner = document.getElementById('birthday-banner');
  if (upcoming.length > 0) {
    banner.textContent = `🎂 ¡Cumpleaños próximo! ${upcoming.map(u => `${u.nombre} (${u.fecha_cumple})`).join(', ')}`;
    banner.classList.remove('hidden');
  }

  document.getElementById('cumpleanos-list').innerHTML = teamProfiles
    .filter(p => p.fecha_cumple)
    .map(p => `<div class="list-item"><strong>🎂 ${p.nombre}</strong><span>${p.fecha_cumple}</span></div>`)
    .join('');
}

async function loadDiasLibres() {
  const { data } = await db.from('dias_libres').select('*').order('fecha_inicio');
  document.getElementById('dias-libres-list').innerHTML = (data || []).map(d => `
    <div class="list-item">
      <div class="item-main">
        <strong>${getProfileName(d.usuario_id)} · ${d.tipo}</strong>
        <span>Del ${d.fecha_inicio} al ${d.fecha_fin}</span>
      </div>
    </div>
  `).join('');
}

// ==========================================================
// RECORDATORIO POR WHATSAPP
// ==========================================================
function shareWhatsAppSummary() {
  const pendientesAseo = aseoCache.filter(a => a.estado !== 'completado')
    .map(a => `• ${a.fecha}: ${a.estado === 'sustituido' ? getProfileName(a.sustituto_id) : getProfileName(a.asignado_id)}`).join('\n') || '• Todo al día';

  const faltantes = inventarioCache.filter(i => i.cantidad_actual <= i.stock_minimo)
    .map(i => `• ${i.producto} (quedan ${i.cantidad_actual})`).join('\n') || '• Inventario completo';

  const texto = `📋 *Resumen TeamHub*\n\n🧹 *Rol de Aseo:*\n${pendientesAseo}\n\n🛒 *Por comprar en Súper / Limpieza:*\n${faltantes}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank');
}

// ==========================================================
// SUBIDA DE ARCHIVOS Y ENVÍO DE FORMULARIOS
// ==========================================================
async function uploadFile(file, folder) {
  if (!file) return '';
  const fileName = `${folder}/${Date.now()}_${file.name}`;
  const { error } = await db.storage.from('archivos-equipo').upload(fileName, file);
  if (error) return '';
  const { data } = db.storage.from('archivos-equipo').getPublicUrl(fileName);
  return data.publicUrl;
}

async function deleteRecord(table, id, reloadFn) {
  if (!confirm('¿Eliminar este registro?')) return;
  await db.from(table).delete().eq('id', id);
  await reloadFn();
}

function setupForms() {
  document.getElementById('form-editar-perfil').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-perfil-id').value;
    const file = document.getElementById('edit-foto').files[0];
    const updates = {
      nombre: document.getElementById('edit-nombre').value,
      puesto: document.getElementById('edit-puesto').value,
      nivel: document.getElementById('edit-nivel').value,
      nue: document.getElementById('edit-nue').value,
      nup: document.getElementById('edit-nup').value,
      telefono: document.getElementById('edit-telefono').value,
      emergencia_tel: document.getElementById('edit-emergencia').value,
      direccion: document.getElementById('edit-direccion').value,
      fecha_cumple: document.getElementById('edit-cumple').value || null,
      gustos_comida: document.getElementById('edit-gustos').value,
      alergias: document.getElementById('edit-alergias').value
    };
    if (file) updates.foto_url = await uploadFile(file, 'perfiles');
    await db.from('perfiles').update(updates).eq('id', id);
    closeModal('modal-editar-perfil');
    await loadProfiles();
  });

  document.getElementById('form-aseo-asignar').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('rol_aseo').insert({
      fecha: document.getElementById('aseo-fecha').value,
      asignado_id: document.getElementById('aseo-usuario-select').value,
      zona: document.getElementById('aseo-zona').value
    });
    closeModal('modal-aseo-asignar');
    await loadAseo();
  });

  document.getElementById('form-sustituir-aseo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const aseoId = document.getElementById('sust-aseo-id').value;
    const deudorId = document.getElementById('sust-deudor-id').value;
    const cubridorId = document.getElementById('sust-cubridor-select').value;
    const fecha = document.getElementById('sust-fecha').value;
    const motivo = document.getElementById('sust-motivo').value;

    await db.from('rol_aseo').update({ sustituto_id: cubridorId, estado: 'sustituido' }).eq('id', aseoId);
    await db.from('deudas_aseo').insert({ deudor_id: deudorId, cubierto_por_id: cubridorId, fecha_falta: fecha, motivo });

    closeModal('modal-sustituir-aseo');
    await loadAseo();
    await loadDeudasAseo();
  });

  document.getElementById('form-caja').addEventListener('submit', async (e) => {
    e.preventDefault();
    const tipo = document.getElementById('caja-tipo').value;
    const file = document.getElementById('caja-ticket-file').files[0];
    const ticketUrl = (tipo === 'gasto' && file) ? await uploadFile(file, 'tickets') : '';

    await db.from('caja_chica').insert({
      tipo,
      usuario_id: document.getElementById('caja-usuario-select').value,
      concepto: document.getElementById('caja-concepto').value,
      monto: parseFloat(document.getElementById('caja-monto').value),
      ticket_url: ticketUrl
    });
    e.target.reset();
    closeModal('modal-caja');
    await loadCajaChica();
  });

  document.getElementById('form-inventario').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('inventario').insert({
      categoria: document.getElementById('inv-categoria').value,
      producto: document.getElementById('inv-producto').value,
      cantidad_actual: parseInt(document.getElementById('inv-actual').value),
      stock_minimo: parseInt(document.getElementById('inv-minimo').value),
      unidad: document.getElementById('inv-unidad').value,
      ultimo_precio: parseFloat(document.getElementById('inv-precio').value)
    });
    e.target.reset();
    closeModal('modal-inventario');
    await loadInventario();
  });

  document.getElementById('form-no-comprar').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('no_comprar').insert({
      producto_marca: document.getElementById('nc-producto').value,
      motivo: document.getElementById('nc-motivo').value,
      reportado_por: myProfile.id
    });
    e.target.reset();
    closeModal('modal-no-comprar');
    await loadNoComprar();
  });

  document.getElementById('form-anuncio').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('anuncios').insert({
      titulo: document.getElementById('anuncio-titulo').value,
      mensaje: document.getElementById('anuncio-mensaje').value,
      importante: document.getElementById('anuncio-importante').checked,
      autor_id: myProfile.id
    });
    e.target.reset();
    closeModal('modal-anuncio');
    await loadAnuncios();
  });

  document.getElementById('form-tarea-periodica').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('tareas_periodicas').insert({ tarea: document.getElementById('tp-nombre').value });
    e.target.reset();
    closeModal('modal-tarea-periodica');
    await loadPeriodicas();
  });

  document.getElementById('form-recre-turno').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('recreatividad_turnos').insert({
      semana_inicio: document.getElementById('recre-fecha').value,
      organizador_id: document.getElementById('recre-usuario-select').value,
      actividad: document.getElementById('recre-actividad').value
    });
    e.target.reset();
    closeModal('modal-recre-turno');
    await loadRecreatividad();
  });

  document.getElementById('form-propuesta').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('recreatividad_propuestas').insert({
      titulo: document.getElementById('prop-titulo').value,
      descripcion: document.getElementById('prop-desc').value,
      autor_id: myProfile.id
    });
    e.target.reset();
    closeModal('modal-propuesta');
    await loadRecreatividad();
  });

  document.getElementById('form-mejor-mes').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('mejor_del_mes').insert({
      mes_anio: document.getElementById('mm-mes').value,
      categoria: document.getElementById('mm-cat').value,
      descripcion: document.getElementById('mm-desc').value,
      autor_id: myProfile.id
    });
    e.target.reset();
    closeModal('modal-mejor-mes');
    await loadRecreatividad();
  });

  document.getElementById('form-dia-libre').addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.from('dias_libres').insert({
      usuario_id: document.getElementById('dl-usuario-select').value,
      tipo: document.getElementById('dl-tipo').value,
      fecha_inicio: document.getElementById('dl-inicio').value,
      fecha_fin: document.getElementById('dl-fin').value
    });
    e.target.reset();
    closeModal('modal-dia-libre');
    await loadDiasLibres();
  });
}