// ==========================================
// CONFIGURACIÓN SUPABASE - OBLIGATORIO
// ==========================================
const SUPABASE_URL = "https://mknxpvpfxlxtenriutzi.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rbnhwdnBmeGx4dGVucml1dHppIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ0NjAzMDQsImV4cCI6MjA5MDAzNjMwNH0.Wv1UESwpx0iVS36gBY_auoQpxxz39x5jPRvK2KKutiU";

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ==========================================
// VARIABLES GLOBALES
// ==========================================
let funcionariosData = [];
let equiposData = [];
let asignacionesData = [];
let chartInstance = null;

// ==========================================
// INICIALIZACIÓN
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    inicializarSistema();
});

async function inicializarSistema() {
    await cargarDatos();
    actualizarDashboard();
    setupEventListeners();
    
    // Actualizar timestamp
    document.getElementById('lastUpdate').textContent = new Date().toLocaleString('es-ES');
}

function setupEventListeners() {
    // Actualizar selects cuando se abren modales
    document.getElementById('modalAsignacion').addEventListener('show.bs.modal', cargarSelectsAsignacion);
}

// ==========================================
// NAVEGACIÓN
// ==========================================
function showSection(sectionId) {
    // Ocultar todas las secciones
    document.querySelectorAll('main > section').forEach(sec => {
        sec.classList.add('d-none');
    });
    
    // Mostrar sección seleccionada
    document.getElementById(sectionId).classList.remove('d-none');
    
    // Actualizar nav activo
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        if(link.getAttribute('onclick')?.includes(sectionId)) {
            link.classList.add('active');
        }
    });
    
    // Recargar datos específicos
    if(sectionId === 'funcionarios') renderizarFuncionarios();
    if(sectionId === 'equipos') renderizarEquipos();
    if(sectionId === 'asignaciones') renderizarAsignaciones();
    if(sectionId === 'dashboard') actualizarDashboard();
}

// ==========================================
// CARGA DE DATOS
// ==========================================
async function cargarDatos() {
    try {
        // Cargar funcionarios
        const { data: funcs, error: errorFuncs } = await supabase
            .from('funcionarios')
            .select('*')
            .order('created_at', { ascending: false });
        
        if(errorFuncs) throw errorFuncs;
        funcionariosData = funcs || [];

        // Cargar equipos
        const { data: equips, error: errorEquips } = await supabase
            .from('equipos')
            .select('*')
            .order('created_at', { ascending: false });
        
        if(errorEquips) throw errorEquips;
        equiposData = equips || [];

        // Cargar asignaciones con relaciones
        const { data: asigs, error: errorAsigs } = await supabase
            .from('asignaciones')
            .select(`
                *,
                funcionario:funcionario_id(nombre, apellido, cargo),
                equipo:equipo_id(tipo, nombre, mac, estado)
            `)
            .order('created_at', { ascending: false });
        
        if(errorAsigs) throw errorAsigs;
        asignacionesData = asigs || [];

    } catch (error) {
        mostrarAlerta('Error al cargar datos: ' + error.message, 'danger');
        console.error(error);
    }
}

// ==========================================
// DASHBOARD
// ==========================================
async function actualizarDashboard() {
    await cargarDatos();
    
    // Métricas
    const totalFunc = funcionariosData.length;
    const totalEquip = equiposData.length;
    const asignados = asignacionesData.length;
    const libres = totalEquip - asignados;
    
    // Actualizar contadores
    document.getElementById('totalFuncionarios').textContent = totalFunc;
    document.getElementById('totalEquipos').textContent = totalEquip;
    document.getElementById('equiposAsignados').textContent = asignados;
    document.getElementById('equiposLibres').textContent = libres > 0 ? libres : 0;
    
    // Barras de progreso
    if(totalEquip > 0) {
        document.getElementById('barAsignados').style.width = (asignados/totalEquip*100) + '%';
        document.getElementById('barLibres').style.width = (libres/totalEquip*100) + '%';
    }
    
    // Últimas asignaciones
    const tbody = document.getElementById('ultimasAsignaciones');
    const ultimas = asignacionesData.slice(0, 5);
    
    if(ultimas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">No hay asignaciones registradas</td></tr>';
    } else {
        tbody.innerHTML = ultimas.map(asig => `
            <tr>
                <td>
                    <div class="d-flex align-items-center gap-2">
                        <div class="bg-primary bg-opacity-10 rounded-circle p-2">
                            <i class="bi bi-person text-primary"></i>
                        </div>
                        <div>
                            <div class="fw-semibold">${asig.funcionario?.nombre} ${asig.funcionario?.apellido}</div>
                            <small class="text-muted">${asig.funcionario?.cargo}</small>
                        </div>
                    </div>
                </td>
                <td>${asig.equipo?.nombre}</td>
                <td><span class="badge bg-info">${asig.equipo?.tipo}</span></td>
                <td>${new Date(asig.created_at).toLocaleDateString('es-ES')}</td>
            </tr>
        `).join('');
    }
    
    // Gráfico de distribución
    renderizarGrafico();
}

function renderizarGrafico() {
    const ctx = document.getElementById('distribucionChart').getContext('2d');
    
    // Contar por tipo
    const porTipo = {};
    equiposData.forEach(eq => {
        porTipo[eq.tipo] = (porTipo[eq.tipo] || 0) + 1;
    });
    
    if(chartInstance) {
        chartInstance.destroy();
    }
    
    chartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: Object.keys(porTipo),
            datasets: [{
                data: Object.values(porTipo),
                backgroundColor: [
                    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'
                ],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        padding: 15,
                        font: { size: 11 }
                    }
                }
            }
        }
    });
}

// ==========================================
// FUNCIONARIOS
// ==========================================
async function guardarFuncionario() {
    const btn = document.getElementById('btnSaveFunc');
    const originalText = btn.textContent;
    
    // Validación
    const nombre = document.getElementById('funcNombre').value.trim();
    const apellido = document.getElementById('funcApellido').value.trim();
    const cargo = document.getElementById('funcCargo').value.trim();
    const area = document.getElementById('funcArea').value;
    
    if(!nombre || !apellido || !cargo || !area) {
        mostrarAlerta('Por favor complete todos los campos obligatorios', 'warning');
        return;
    }
    
    try {
        btn.innerHTML = '<span class="loading-spinner"></span> Guardando...';
        
        const { data, error } = await supabase
            .from('funcionarios')
            .insert([{ nombre, apellido, cargo, area }])
            .select();
        
        if(error) throw error;
        
        mostrarAlerta('Funcionario registrado exitosamente', 'success');
        document.getElementById('formFuncionario').reset();
        bootstrap.Modal.getInstance(document.getElementById('modalFuncionario')).hide();
        
        await cargarDatos();
        renderizarFuncionarios();
        actualizarDashboard();
        
    } catch (error) {
        mostrarAlerta('Error: ' + error.message, 'danger');
    } finally {
        btn.textContent = originalText;
    }
}

function renderizarFuncionarios() {
    const tbody = document.getElementById('listaFuncionarios');
    
    if(funcionariosData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No hay funcionarios registrados</td></tr>';
        return;
    }
    
    tbody.innerHTML = funcionariosData.map(func => `
        <tr>
            <td>
                <div class="d-flex align-items-center gap-2">
                    <div class="bg-primary bg-opacity-10 rounded-circle p-2">
                        <span class="fw-bold text-primary">${func.nombre[0]}${func.apellido[0]}</span>
                    </div>
                    <div>
                        <div class="fw-semibold">${func.nombre} ${func.apellido}</div>
                    </div>
                </div>
            </td>
            <td>${func.cargo}</td>
            <td><span class="badge bg-secondary">${func.area}</span></td>
            <td>${new Date(func.created_at).toLocaleDateString('es-ES')}</td>
            <td>
                <button class="btn btn-sm btn-outline-danger" onclick="eliminarFuncionario('${func.id}')">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

async function eliminarFuncionario(id) {
    if(!confirm('¿Está seguro de eliminar este funcionario?')) return;
    
    try {
        const { error } = await supabase.from('funcionarios').delete().eq('id', id);
        if(error) throw error;
        
        mostrarAlerta('Funcionario eliminado', 'success');
        await cargarDatos();
        renderizarFuncionarios();
        actualizarDashboard();
    } catch(error) {
        mostrarAlerta('Error al eliminar: ' + error.message, 'danger');
    }
}

// ==========================================
// EQUIPOS
// ==========================================
async function guardarEquipo() {
    const btn = document.getElementById('btnSaveEquipo');
    const originalText = btn.textContent;
    
    const tipo = document.getElementById('equipoTipo').value;
    const nombre = document.getElementById('equipoNombre').value.trim();
    const ip = document.getElementById('equipoIP').value.trim();
    const mac = document.getElementById('equipoMAC').value.trim().toUpperCase();
    const estado = document.getElementById('equipoEstado').value;
    
    if(!tipo || !nombre || !mac) {
        mostrarAlerta('Por favor complete todos los campos obligatorios', 'warning');
        return;
    }
    
    // Validar formato MAC
    const macRegex = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;
    if(!macRegex.test(mac)) {
        mostrarAlerta('Formato de MAC inválido. Use: AA:BB:CC:DD:EE:FF', 'warning');
        return;
    }
    
    try {
        btn.innerHTML = '<span class="loading-spinner"></span> Guardando...';
        
        // Verificar MAC única
        const { data: existente } = await supabase
            .from('equipos')
            .select('id')
            .eq('mac', mac)
            .single();
        
        if(existente) {
            mostrarAlerta('Ya existe un equipo con esta dirección MAC', 'warning');
            return;
        }
        
        const { data, error } = await supabase
            .from('equipos')
            .insert([{ tipo, nombre, ip, mac, estado }])
            .select();
        
        if(error) throw error;
        
        mostrarAlerta('Equipo registrado exitosamente', 'success');
        document.getElementById('formEquipo').reset();
        bootstrap.Modal.getInstance(document.getElementById('modalEquipo')).hide();
        
        await cargarDatos();
        renderizarEquipos();
        actualizarDashboard();
        
    } catch (error) {
        mostrarAlerta('Error: ' + error.message, 'danger');
    } finally {
        btn.textContent = originalText;
    }
}

function renderizarEquipos() {
    const tbody = document.getElementById('listaEquipos');
    
    if(equiposData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No hay equipos registrados</td></tr>';
        return;
    }
    
    const getEstadoBadge = (estado) => {
        const classes = {
            'Libre': 'badge-libre',
            'Asignado': 'badge-asignado',
            'Mantenimiento': 'badge-mantenimiento',
            'Baja': 'bg-secondary'
        };
        return `<span class="badge-estado ${classes[estado] || 'badge-libre'}">${estado}</span>`;
    };
    
    tbody.innerHTML = equiposData.map(equipo => `
        <tr>
            <td><i class="bi bi-${getIconoEquipo(equipo.tipo)} me-2 text-primary"></i>${equipo.tipo}</td>
            <td class="fw-semibold">${equipo.nombre}</td>
            <td><code>${equipo.ip || '-'}</code></td>
            <td><code class="text-muted">${equipo.mac}</code></td>
            <td>${getEstadoBadge(equipo.estado)}</td>
            <td>
                <button class="btn btn-sm btn-outline-danger" onclick="eliminarEquipo('${equipo.id}')">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

function getIconoEquipo(tipo) {
    const iconos = {
        'Computadora': 'pc-display',
        'Laptop': 'laptop',
        'Impresora': 'printer',
        'Teléfono': 'telephone',
        'Tablet': 'tablet',
        'Monitor': 'display'
    };
    return iconos[tipo] || 'device-ssd';
}

async function eliminarEquipo(id) {
    if(!confirm('¿Está seguro de eliminar este equipo?')) return;
    
    try {
        const { error } = await supabase.from('equipos').delete().eq('id', id);
        if(error) throw error;
        
        mostrarAlerta('Equipo eliminado', 'success');
        await cargarDatos();
        renderizarEquipos();
        actualizarDashboard();
    } catch(error) {
        mostrarAlerta('Error al eliminar: ' + error.message, 'danger');
    }
}

// ==========================================
// ASIGNACIONES
// ==========================================
async function cargarSelectsAsignacion() {
    await cargarDatos();
    
    const selectFunc = document.getElementById('asigFuncionario');
    const selectEquipo = document.getElementById('asigEquipo');
    
    // Cargar funcionarios
    selectFunc.innerHTML = '<option value="">Seleccione funcionario...</option>' +
        funcionariosData.map(f => `<option value="${f.id}">${f.nombre} ${f.apellido} - ${f.cargo}</option>`).join('');
    
    // Cargar equipos libres
    const equiposLibres = equiposData.filter(e => e.estado === 'Libre');
    selectEquipo.innerHTML = '<option value="">Seleccione equipo...</option>' +
        equiposLibres.map(e => `<option value="${e.id}">${e.tipo}: ${e.nombre} (${e.mac})</option>`).join('');
    
    if(equiposLibres.length === 0) {
        selectEquipo.innerHTML = '<option value="">No hay equipos libres disponibles</option>';
    }
}

async function guardarAsignacion() {
    const btn = document.getElementById('btnSaveAsig');
    const originalText = btn.textContent;
    
    const funcionarioId = document.getElementById('asigFuncionario').value;
    const equipoId = document.getElementById('asigEquipo').value;
    
    if(!funcionarioId || !equipoId) {
        mostrarAlerta('Por favor seleccione funcionario y equipo', 'warning');
        return;
    }
    
    try {
        btn.innerHTML = '<span class="loading-spinner"></span> Creando...';
        
        // Crear asignación
        const { error: errorAsig } = await supabase
            .from('asignaciones')
            .insert([{ funcionario_id: funcionarioId, equipo_id: equipoId }]);
        
        if(errorAsig) throw errorAsig;
        
        // Actualizar estado del equipo
        const { error: errorUpdate } = await supabase
            .from('equipos')
            .update({ estado: 'Asignado' })
            .eq('id', equipoId);
        
        if(errorUpdate) throw errorUpdate;
        
        mostrarAlerta('Asignación creada exitosamente', 'success');
        document.getElementById('formAsignacion').reset();
        bootstrap.Modal.getInstance(document.getElementById('modalAsignacion')).hide();
        
        await cargarDatos();
        renderizarAsignaciones();
        actualizarDashboard();
        
    } catch (error) {
        mostrarAlerta('Error: ' + error.message, 'danger');
    } finally {
        btn.textContent = originalText;
    }
}

function renderizarAsignaciones() {
    const tbody = document.getElementById('listaAsignaciones');
    
    if(asignacionesData.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No hay asignaciones registradas</td></tr>';
        return;
    }
    
    tbody.innerHTML = asignacionesData.map(asig => `
        <tr>
            <td>
                <div class="d-flex align-items-center gap-2">
                    <div class="bg-primary bg-opacity-10 rounded-circle p-2">
                        <span class="fw-bold text-primary small">
                            ${asig.funcionario?.nombre?.[0] || ''}${asig.funcionario?.apellido?.[0] || ''}
                        </span>
                    </div>
                    <div>
                        <div class="fw-semibold">${asig.funcionario?.nombre} ${asig.funcionario?.apellido}</div>
                        <small class="text-muted">${asig.funcionario?.cargo}</small>
                    </div>
                </div>
            </td>
            <td>
                <div class="fw-semibold">${asig.equipo?.nombre}</div>
                <small class="text-muted"><code>${asig.equipo?.mac}</code></small>
            </td>
            <td><span class="badge bg-info">${asig.equipo?.tipo}</span></td>
            <td>${new Date(asig.created_at).toLocaleDateString('es-ES')}</td>
            <td>
                <button class="btn btn-sm btn-outline-danger" onclick="eliminarAsignacion('${asig.id}', '${asig.equipo_id}')">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

async function eliminarAsignacion(id, equipoId) {
    if(!confirm('¿Está seguro de eliminar esta asignación? El equipo volverá a estado "Libre"')) return;
    
    try {
        // Eliminar asignación
        const { error: errorDel } = await supabase.from('asignaciones').delete().eq('id', id);
        if(errorDel) throw errorDel;
        
        // Liberar equipo
        const { error: errorUpdate } = await supabase
            .from('equipos')
            .update({ estado: 'Libre' })
            .eq('id', equipoId);
        
        if(errorUpdate) throw errorUpdate;
        
        mostrarAlerta('Asignación eliminada y equipo liberado', 'success');
        await cargarDatos();
        renderizarAsignaciones();
        actualizarDashboard();
    } catch(error) {
        mostrarAlerta('Error al eliminar: ' + error.message, 'danger');
    }
}

// ==========================================
// EXPORTACIÓN
// ==========================================
function exportarExcel(tipo) {
    let data, filename;
    
    switch(tipo) {
        case 'funcionarios':
            data = funcionariosData.map(f => ({
                Nombre: f.nombre,
                Apellido: f.apellido,
                Cargo: f.cargo,
                Area: f.area,
                'Fecha Registro': new Date(f.created_at).toLocaleDateString('es-ES')
            }));
            filename = 'Funcionarios.xlsx';
            break;
        case 'equipos':
            data = equiposData.map(e => ({
                Tipo: e.tipo,
                Nombre: e.nombre,
                IP: e.ip,
                MAC: e.mac,
                Estado: e.estado,
                'Fecha Registro': new Date(e.created_at).toLocaleDateString('es-ES')
            }));
            filename = 'Equipos.xlsx';
            break;
        case 'asignaciones':
            data = asignacionesData.map(a => ({
                Funcionario: `${a.funcionario?.nombre} ${a.funcionario?.apellido}`,
                Cargo: a.funcionario?.cargo,
                Equipo: a.equipo?.nombre,
                Tipo: a.equipo?.tipo,
                MAC: a.equipo?.mac,
                'Fecha Asignación': new Date(a.created_at).toLocaleDateString('es-ES')
            }));
            filename = 'Asignaciones.xlsx';
            break;
    }
    
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tipo);
    XLSX.writeFile(wb, filename);
    
    mostrarAlerta(`Archivo ${filename} descargado`, 'success');
}

function exportarPDF(tipo) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Título
    doc.setFontSize(18);
    doc.text(`Reporte de ${tipo.charAt(0).toUpperCase() + tipo.slice(1)}`, 14, 20);
    
    doc.setFontSize(11);
    doc.text(`Generado: ${new Date().toLocaleString('es-ES')}`, 14, 30);
    
    let y = 45;
    const lineHeight = 7;
    
    switch(tipo) {
        case 'funcionarios':
            doc.setFontSize(10);
            funcionariosData.forEach((f, i) => {
                if(y > 270) {
                    doc.addPage();
                    y = 20;
                }
                doc.text(`${i+1}. ${f.nombre} ${f.apellido} - ${f.cargo} (${f.area})`, 14, y);
                y += lineHeight;
            });
            break;
        case 'equipos':
            doc.setFontSize(10);
            equiposData.forEach((e, i) => {
                if(y > 270) {
                    doc.addPage();
                    y = 20;
                }
                doc.text(`${i+1}. ${e.tipo}: ${e.nombre} | MAC: ${e.mac} | Estado: ${e.estado}`, 14, y);
                y += lineHeight;
            });
            break;
        case 'asignaciones':
            doc.setFontSize(10);
            asignacionesData.forEach((a, i) => {
                if(y > 270) {
                    doc.addPage();
                    y = 20;
                }
                const func = `${a.funcionario?.nombre} ${a.funcionario?.apellido}`;
                const eq = `${a.equipo?.tipo}: ${a.equipo?.nombre}`;
                doc.text(`${i+1}. ${func} → ${eq}`, 14, y);
                y += lineHeight;
            });
            break;
    }
    
    doc.save(`${tipo}_${new Date().toISOString().split('T')[0]}.pdf`);
    mostrarAlerta('PDF generado correctamente', 'success');
}

// ==========================================
// UTILIDADES
// ==========================================
function filterTable(tableId, query) {
    const table = document.getElementById(tableId);
    const rows = table.getElementsByTagName('tbody')[0].getElementsByTagName('tr');
    const lowerQuery = query.toLowerCase();
    
    for(let row of rows) {
        const text = row.textContent.toLowerCase();
        row.style.display = text.includes(lowerQuery) ? '' : 'none';
    }
}

function mostrarAlerta(mensaje, tipo) {
    const container = document.getElementById('alertContainer');
    const alertId = 'alert-' + Date.now();
    
    const alertHTML = `
        <div id="${alertId}" class="alert alert-${tipo} alert-floating alert-dismissible fade show" role="alert">
            <div class="d-flex align-items-center gap-2">
                <i class="bi bi-${tipo === 'success' ? 'check-circle' : tipo === 'warning' ? 'exclamation-triangle' : 'x-circle'}-fill"></i>
                <div>${mensaje}</div>
            </div>
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `;
    
    container.insertAdjacentHTML('beforeend', alertHTML);
    
    setTimeout(() => {
        const alert = document.getElementById(alertId);
        if(alert) {
            const bsAlert = bootstrap.Alert.getInstance(alert);
            if(bsAlert) bsAlert.close();
            else alert.remove();
        }
    }, 5000);
}

// Auto-refresh cada 30 segundos
setInterval(() => {
    cargarDatos().then(() => {
        const activeSection = document.querySelector('main > section:not(.d-none)').id;
        if(activeSection === 'dashboard') actualizarDashboard();
    });
}, 30000);