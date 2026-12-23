/* ===== Lógica de TekVisión (la misma corre en Google Sheets y en la versión de prueba) ===== */
var TABLAS = {
  Categorias: ['id','nombre','orden','activo','margen'],
  Productos: ['id','categoria','nombre','marca','modelo','tipo','resolucion','tecnologia','ir','unidad','costo','precio','proveedor','nota','activo','actualizado','por','codigo','ficha','fotos'],
  Historial_Precios: ['id','fecha','producto_id','producto','costo_antes','costo','precio_antes','precio','quien','origen'],
  Clientes: ['id','nombre','telefono','direccion','contacto','actualizado','por','mapa','activo'],
  Cotizaciones: ['id','numero','fecha','vence','cliente_id','cliente','telefono','direccion','contacto','estado','con_isv','subtotal','impuesto','total','costo_total','vendedor','lineas','unitario','creado','actualizado','por','fotos','seguido','ultop','avisado','instalado','gar_eq','gar_mo','plan'],
  Visitas: ['id','cot_id','cliente_id','cliente','telefono','fecha','falla','hecho','tipo','cobro','quien','fotos','creado','por','activo'],
  Fotos: ['id','cot_id','tipo','fecha','por','p1','p2','p3','p4','p5','p6'],
  Costos: ['id','producto_id','proveedor','costo','fecha','numero','compra_id','creado','por'],
  Compras: ['id','proveedor','numero','fecha','paginas','lineas','creado','por','activo'],
  Usuarios: ['id','nombre','rol','hash','sal','temporal','permisos','activo','correo','restablecer','perfil','foto'],
  Sesiones: ['id','usuario','dispositivo','creada','ultima','activa'],
  Bitacora: ['id','fecha','usuario','accion','detalle','dispositivo','inicio','fin']
};
var NUMERICOS = ['orden','costo','precio','costo_antes','precio_antes','subtotal','impuesto','total','costo_total','margen','cobro'];
var PERMISOS = ['cotizar','estados','productos','ganancias','eliminar','historial'];
var VERSION = 8; /* subir cuando cambie este archivo */
/* lo que se puede hacer sin señal y subir después */
var SIN_SENAL = ['cotizacion','estado','seguimiento','foto_nueva','cliente','visita','instalacion'];
var MAX_FOTOS = 20, MAX_FOTOS_PROD = 6, MAX_FOTOS_VIS = 6;
/* marcas escritas siempre igual. Las primeras salen arriba en la lista */
var MARCAS1 = ['Hikvision','Dahua','Epcom','HiLook','Ezviz'];
var MARCAS2 = ['Skylink','APC','Aruba','Axis','Belden','Bosch','CDP','Cisco','CommScope','CyberPower','D-Link','Forza','Furukawa','Grandstream','Hanwha','Imou','Linked Pro','LinkBasic','Meriva','MikroTik','Netgear','Nexxt','Panduit','Power DC','Provision-ISR','Reolink','Ruijie Reyee','Samsung','Saxxon','Seagate','Steren','Tapo','Tenda','Tibox','Toshiba','TP-Link','Tripp Lite','Ubiquiti','Uniview','VIGI','Vivotek','Western Digital','Xiaomi','ZKTeco'];
var PROVEEDORES = ['Skytek','Sisetec'];
function provBien(m){ var t=String(m||'').trim(), k=llaveMarca(t); if(/^(skyte(k|c|ch|kh)|gys(distribuidora)?)$/.test(k)) return 'Skytek'; if(/^([cs]i[cs]ete[ck]|cctech)(smartsystems)?$/.test(k)) return 'Sisetec'; return t; }
function llaveMarca(m){ return String(m||'').toLowerCase().replace(/[^a-z0-9ñ]/g,''); }
function marcaBien(m){ var t=String(m||'').trim(), k=llaveMarca(t), a=MARCAS1.concat(MARCAS2); for(var i=0;i<a.length;i++) if(llaveMarca(a[i])===k) return a[i]; return t; }
var ISV = 0.15, VIGENCIA_DIAS = 5;

function r2(n){ return Math.round((Number(n)+Number.EPSILON)*100)/100; }
/* precio de venta = costo + porcentaje de ganancia sobre el costo */
function conGanancia(costo,pct){ return r2(Number(costo)*(1+Number(pct)/100)); }
function vacio(v){ return v===''||v===null||v===undefined; }
function num(v){ if(vacio(v)) return ''; var n=Number(v); if(!isFinite(n)||n<0) throw new Error('Hay un número que no es válido.'); return r2(n); }
function txt(v,max){ return String(vacio(v)?'':v).trim().slice(0,max||300); }
function p2(n){ return (n<10?'0':'')+n; }
/* Honduras es UTC-6 todo el año */
function hn(d){ var x=new Date(d.getTime()-6*3600000); return {a:x.getUTCFullYear(),m:x.getUTCMonth()+1,d:x.getUTCDate(),h:x.getUTCHours(),n:x.getUTCMinutes()}; }
function fechaHN(d){ var x=hn(d); return x.a+'-'+p2(x.m)+'-'+p2(x.d); }
function horaHN(d){ var x=hn(d); return fechaHN(d)+' '+p2(x.h)+':'+p2(x.n); }
/* Correlativo: último dígito del año + letra del mes (A=enero ... L=diciembre) + día y hora */
function correlativo(d, usados){
  var x=hn(d), base='TV-'+(x.a%10)+'ABCDEFGHIJKL'.charAt(x.m-1)+'-'+p2(x.d)+p2(x.h), n=base, i=0;
  while(usados[n]){ n=base+(i<26?'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.charAt(i):'Z'+(i-24)); i++; }
  return n;
}
/* ubicación: coordenadas "lat,lon" o un enlace de Google Maps. Nada más. */
function mapaLimpio(v){
  var s=txt(v,600), m; if(!s) return '';
  m=s.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/)||s.match(/[?&](?:q|query|destination|ll)=(-?\d{1,2}\.\d+)(?:,|%2C)(-?\d{1,3}\.\d+)/i)||s.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/)||s.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if(m&&(/^[-\d]/.test(s)||/google\./i.test(s))&&Math.abs(m[1])<=90&&Math.abs(m[2])<=180) return Number(m[1]).toFixed(6)+','+Number(m[2]).toFixed(6);
  m=s.match(/https:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]{2,6}|(?:www\.)?google\.[a-z.]{2,6}\/maps)[\/?][^\s"'<>]*/i);
  if(m) return m[0].slice(0,500);
  throw new Error('Esa ubicación no se reconoce. Pegue el enlace de Google Maps o use su ubicación actual.');
}
/* plan de instalación: se guarda como texto; si no es un plan de verdad, no se guarda nada */
function planLimpio(s){ s=String(s||''); if(!s||s.length>14000) return ''; try{ var o=JSON.parse(s); return o&&Object.prototype.toString.call(o.z)==='[object Array]'?JSON.stringify(o):''; }catch(e){ return ''; } }
function imagenOk(s,max){ return s.length<=max&&/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(s); }
/* total de línea redondeado; el ISV sale del subtotal */
function totales(lineas, conIsv){
  var s=0,c=0,vendidoConCosto=0,sinCosto=0,g=0; /* g: lo que sí lleva ISV */
  lineas.forEach(function(l){ var t=r2(l.cant*l.precio); s+=t; if(l.isv!=='no') g+=t;
    if(vacio(l.costo)) sinCosto++; else { c+=r2(l.cant*l.costo); vendidoConCosto+=t; } });
  s=r2(s); g=conIsv?r2(g):0; var i=r2(g*ISV);
  return {subtotal:s,gravado:g,impuesto:i,total:r2(s+i),costo:r2(c),ganancia:r2(vendidoConCosto-c),sinCosto:sinCosto};
}

/* a quién hay que recordarle: un correo al tercer día y otro el día que vence. Nada si ya le hablaron, se aprobó o no se hizo. */
function porAvisar(db, ahora){
  function dia(n){ return fechaHN(new Date(ahora.getTime()+n*86400000)); }
  var hoy=dia(0), hace3=dia(-3), ayer=dia(-1);
  return db.all('Cotizaciones').map(function(c){
    if(!c.id||c.estado!=='pendiente'||c.seguido||String(c.avisado)==='5') return null;
    if(c.vence===hoy||c.vence===ayer) return {c:c,n:'5',t:c.vence===hoy?'Hoy vence':'Venció ayer'};
    if(c.fecha<=hace3&&c.vence>hoy&&String(c.avisado)!=='3') return {c:c,n:'3',t:'Lleva 3 días o más sin respuesta'};
    return null; }).filter(Boolean);
}
function mandarAvisos(db, env){
  var a=porAvisar(db,env.ahora); if(!a.length) return 0;
  var para=db.all('Usuarios').filter(function(u){return (u.rol==='admin'||u.rol==='socio')&&u.activo!=='no'&&correoOk(u.correo);}).map(function(u){return u.correo;}); if(!para.length) return 0;
  env.correoAviso(para,a);
  a.forEach(function(x){ x.c.avisado=x.n; db.upsert('Cotizaciones',x.c); });
  db.append('Bitacora',{id:env.id(),fecha:horaHN(env.ahora),usuario:'TekVision',accion:'Mandó un aviso por correo',detalle:a.map(function(x){return x.c.numero+' · '+x.c.cliente;}).join(', ').slice(0,400),dispositivo:'',inicio:'',fin:''}); return a.length;
}
function respaldoSemanal(db, env){
  if(!env.tocaRespaldo()) return; var ad=db.all('Usuarios').filter(function(u){return u.rol==='admin'&&correoOk(u.correo);})[0]; if(!ad) return;
  try{ env.mandarRespaldo(ad.correo,db); db.append('Bitacora',{id:env.id(),fecha:horaHN(env.ahora),usuario:'TekVision',accion:'Mandó el respaldo de la semana',detalle:'Al correo de '+ad.nombre,dispositivo:'',inicio:'',fin:''}); }catch(er){ env.respaldoFallo(); }
}
/* db: {all(t), upsert(t,obj), append(t,obj)}   env: {ahora,id(),hash(clave,sal),firmar(u),leerToken(t)} */
function correoOk(c){ return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(c); }
function atender(req, db, env){
  var ahora=env.ahora, sello=horaHN(ahora);
  function usuario(id){ return db.all('Usuarios').filter(function(u){return u.id===id;})[0]; }
  function bit(u,accion,detalle){ db.append('Bitacora',{id:env.id(),fecha:sello,usuario:u,accion:accion,detalle:txt(detalle,400),dispositivo:txt(req.dispositivo,80),inicio:txt(req.inicio,20),fin:req.inicio?sello:''}); }
  function sesionNueva(u){ var s={id:env.id(),usuario:u.id,dispositivo:txt(req.dispositivo,80),creada:sello,ultima:sello,activa:'si'}; db.append('Sesiones',s); return s.id; }
  function cerrarSesiones(uid,menos){ var n=0; db.all('Sesiones').slice().forEach(function(s){ if(s.usuario===uid&&s.activa==='si'&&s.id!==menos){ s.activa='no'; db.upsert('Sesiones',s); n++; } }); return n; }
  function perfilDe(u){ try{ return JSON.parse(u.perfil||'{}'); }catch(e){ return {}; } }
  function ponerClave(u,clave,temporal){ u.sal=env.id()+env.id(); u.hash=env.hash(clave,u.sal); u.temporal=temporal; }
  if(req.accion==='olvide'){
    var io=txt(req.usuario,30).toLowerCase(), uo=usuario(io); if(env.bloqueado('r_'+io)) throw new Error('Ya se enviaron varios códigos. Espere 15 minutos.'); env.fallo('r_'+io);
    if(uo&&uo.activo!=='no'&&correoOk(uo.correo)){ var cod=env.codigo(); env.guardar('cod_'+io,env.hash(cod,uo.id)); env.limpio('c_'+io); env.correo(uo.correo,cod,uo.nombre); bit(uo.nombre,'Pidió un código para recuperar la contraseña',''); }
    return {};
  }
  if(req.accion==='recuperar'){
    var ir=txt(req.usuario,30).toLowerCase(), ur=usuario(ir), g0=env.sacar('cod_'+ir);
    if(env.bloqueado('c_'+ir)) throw new Error('Muchos intentos. Espere 15 minutos.');
    if(!ur||ur.activo==='no'||!g0||env.hash(txt(req.codigo,10),ur.id)!==g0){ env.fallo('c_'+ir); throw new Error('El código no es correcto o ya venció.'); }
    if(String(req.nueva||'').length<8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
    ponerClave(ur,String(req.nueva),'no'); ur.restablecer=''; db.upsert('Usuarios',ur); env.guardar('cod_'+ir,''); env.limpio(ir); bit(ur.nombre,'Recuperó su contraseña','Con código por correo'); cerrarSesiones(ur.id);
    return {token:env.firmar(ur,sesionNueva(ur))};
  }
  if(req.accion==='entrar'){
    var id=txt(req.usuario,30).toLowerCase(), u0=usuario(id);
    if(env.bloqueado(id)) throw new Error('Muchos intentos. Espere 15 minutos.');
    /* clave temporal puesta desde la hoja o el chat (columna "restablecer") */
    if(u0&&u0.restablecer){ ponerClave(u0,String(u0.restablecer),'si'); u0.restablecer=''; db.upsert('Usuarios',u0); bit(u0.nombre,'Se le puso contraseña temporal','Desde la hoja o el chat'); }
    if(!u0||u0.activo==='no'||!u0.hash||env.hash(String(req.clave||''),u0.sal)!==u0.hash){ env.fallo(id); throw new Error('Usuario o contraseña incorrectos.'); }
    env.limpio(id); bit(u0.nombre,'Entró a la app','');
    return {token:env.firmar(u0,sesionNueva(u0)), temporal:u0.temporal==='si', correo:u0.correo};
  }
  var yo=env.leerToken(req.token, usuario);
  var ses=yo&&db.all('Sesiones').filter(function(s){return s.id===env.sid&&s.usuario===yo.id&&s.activa==='si';})[0];
  if(!yo||!ses){ var e=new Error('Vuelva a iniciar sesión.'); e.codigo='sesion'; throw e; }
  var admin=yo.rol==='admin', permitidos=String(yo.permisos||'').split(',');
  function puede(p){ return admin||(p==='historial'&&yo.rol==='socio')||permitidos.indexOf(p)>=0; }
  function exigir(p){ if(!puede(p)) throw new Error('Javi no le ha dado permiso para esto.'); }
  function uno(t,id){ return db.all(t).filter(function(x){return x.id===id;})[0]; }
  if(req.accion==='clave'){
    if(String(req.nueva||'').length<8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
    if(yo.temporal!=='si'){ if(env.bloqueado(yo.id)) throw new Error('Muchos intentos. Espere 15 minutos.'); if(env.hash(String(req.actual||''),yo.sal)!==yo.hash){ env.fallo(yo.id); throw new Error('La contraseña actual no es correcta.'); } }
    var mail=txt(req.correo,120); if(!correoOk(mail)) throw new Error('Ponga un correo válido. Ahí le llega el código si olvida la contraseña.');
    yo.correo=mail; ponerClave(yo,String(req.nueva),'no'); db.upsert('Usuarios',yo);
    bit(yo.nombre,'Cambió su contraseña',''); cerrarSesiones(yo.id,ses.id); return {token:env.firmar(yo,ses.id)};
  }
  if(yo.temporal==='si') throw new Error('Primero cambie su contraseña temporal.');

  /* lo hecho sin señal llega con la hora en que se hizo (máximo 30 días atrás) */
  var selloReal=sello, cuando=Number(req.cuando), tarde='';
  if(cuando&&SIN_SENAL.indexOf(req.accion)>=0&&cuando<=ahora.getTime()+300000&&cuando>ahora.getTime()-30*86400000){ ahora=new Date(cuando); sello=horaHN(ahora); tarde=' · hecho sin conexión'; }
  function sal(o){ if(!req.corto) o.datos=datos(); return o; }
  function salCot(c){ return sal({id:c.id,numero:c.numero,actualizado:c.actualizado,cliente_id:c.cliente_id}); }
  function marca(){ return sello+'#'+env.id().slice(0,4); }
  function choque(c){ if(req.base&&req.base!==c.actualizado&&!req.forzar) chocan(); }
  function chocan(){ var ex=new Error('El otro usuario cambió esta cotización hace un momento. Vuelva a abrirla.'); ex.codigo='conflicto'; throw ex; }
  function cotViva(id){ var c=uno('Cotizaciones',id); if(!c||c.estado==='eliminada') throw new Error('Esa cotización ya no existe.'); return c; }
  function lista(s){ return String(s||'').split(',').filter(Boolean); }

  function precioNuevo(p,antes,quien,origen){
    db.append('Historial_Precios',{id:env.id(),fecha:sello,producto_id:p.id,producto:p.nombre,costo_antes:antes?antes.costo:'',costo:p.costo,precio_antes:antes?antes.precio:'',precio:p.precio,quien:quien,origen:origen});
  }
  function mismoProv(v){ v=provBien(v); var y=db.all('Costos').concat(db.all('Productos')).filter(function(x){return x.proveedor&&llaveMarca(provBien(x.proveedor))===llaveMarca(v);})[0]; return y?provBien(y.proveedor):v; }
  function fechaOk(f){ f=txt(f,10); return /^\d{4}-\d{2}-\d{2}$/.test(f)&&f<=fechaHN(env.ahora)?f:fechaHN(ahora); }
  function ponerCosto(pid,prov,c,f,n,comp){ db.append('Costos',{id:env.id(),producto_id:pid,proveedor:prov,costo:c,fecha:f,numero:n,compra_id:comp,creado:sello,por:yo.nombre}); }
  /* cambia el costo; el precio de venta no se toca, salvo que no tenga */
  function usarCosto(p,c,prov,origen){ var an={costo:p.costo,precio:p.precio}, mg=(uno('Categorias',p.categoria)||{}).margen; p.costo=c; p.proveedor=prov; if(vacio(p.precio)&&!vacio(mg)) p.precio=conGanancia(c,mg); p.actualizado=sello; p.por=yo.nombre; db.upsert('Productos',p); if(String(an.costo)!==String(p.costo)||String(an.precio)!==String(p.precio)) precioNuevo(p,an,yo.nombre,origen); }
  /* si alguien cambió un precio directo en la hoja (o desde el chat), queda en el historial */
  function cuadrarHistorial(){
    var ult={}; db.all('Historial_Precios').forEach(function(h){ if(!ult[h.producto_id]||h.fecha>=ult[h.producto_id].fecha) ult[h.producto_id]=h; });
    var mg={}; db.all('Categorias').forEach(function(c){ mg[c.id]=c.margen; });
    db.all('Productos').forEach(function(p){ if(!p.id) return; var h=ult[p.id];
      if(vacio(p.precio)&&!vacio(p.costo)&&!vacio(mg[p.categoria])){ p.precio=conGanancia(p.costo,mg[p.categoria]); db.upsert('Productos',p); }
      if(!h||String(h.precio)!==String(p.precio)||String(h.costo)!==String(p.costo)) precioNuevo(p,h,p.por||'Hoja','Hoja o chat'); });
  }
  function datos(){
    cuadrarHistorial(); if(String(ses.ultima).slice(0,13)!==selloReal.slice(0,13)){ ses.ultima=selloReal; db.upsert('Sesiones',ses); } var g=puede('ganancias');
    function sin(o,ks){ if(g) return o; var c={}; for(var k in o) if(ks.indexOf(k)<0) c[k]=o[k]; return c; }
    return {version:VERSION,yo:{id:yo.id,nombre:yo.nombre,rol:yo.rol,correo:yo.correo||'',perfil:perfilDe(yo),foto:yo.foto||'',
      sesiones:db.all('Sesiones').filter(function(s){return s.usuario===yo.id&&s.activa==='si';}).map(function(s){return {id:s.id,dispositivo:s.dispositivo,creada:s.creada,ultima:s.ultima,esta:s.id===ses.id};}),permisos:PERMISOS.filter(puede)},
      categorias:db.all('Categorias').filter(function(c){return c.id&&c.activo!=='no';}).map(function(c){return sin(c,['margen']);}),
      productos:db.all('Productos').filter(function(p){return p.id;}).map(function(p){return sin(p,['costo','proveedor','codigo']);}),
      costos:g?db.all('Costos').filter(function(c){return c.id&&c.proveedor;}):[], compras:g?db.all('Compras').filter(function(c){return c.id&&c.activo!=='no';}):[],
      historial:db.all('Historial_Precios').map(function(h){return sin(h,['costo','costo_antes']);}),
      clientes:db.all('Clientes').filter(function(c){return c.id&&c.activo!=='no';}),
      visitas:db.all('Visitas').filter(function(x){return x.id&&x.activo!=='no';}),
      respaldo:admin&&env.respaldoFecha?env.respaldoFecha():'',reloj:admin&&env.relojFecha?env.relojFecha():'',
      cotizaciones:db.all('Cotizaciones').filter(function(c){return c.id&&c.estado!=='eliminada';}).map(function(c){ var o=sin(c,['costo_total']), k={}; for(var a in o) k[a]=o[a];
        k.lineas=JSON.parse(c.lineas||'[]').map(function(l){return sin(l,['costo']);}); return k; }),
      bitacora:puede('historial')?db.all('Bitacora').slice(-400):[],
      personas:db.all('Usuarios').map(function(u){ var p=perfilDe(u); return {id:u.id,nombre:u.nombre,cargo:p.cargo||'',frase:p.frase||'',avatar:p.avatar||'',color:p.color||'',foto:u.foto||''}; }),
      usuarios:!admin?[]:db.all('Usuarios').map(function(u){return {id:u.id,nombre:u.nombre,rol:u.rol,permisos:String(u.permisos||'').split(','),activo:u.activo,tieneCorreo:!!u.correo,whatsapp:perfilDe(u).whatsapp||''};})};
  }

  switch(req.accion){
  case 'datos': {
    if(env.tocaRespaldo) respaldoSemanal(db,env);
    if(env.tocaAviso&&env.tocaAviso()) try{ mandarAvisos(db,env); }catch(ea){}
    return datos();
  }
  case 'respaldo': {
    if(!admin) throw new Error('Solo Javi puede hacer esto.'); if(!correoOk(yo.correo)) throw new Error('Primero registre su correo en Mi contraseña y correo.');
    if(env.bloqueado('resp')) throw new Error('Ya mandó varios respaldos. Espere 15 minutos.'); env.fallo('resp');
    if(env.mandarRespaldo) env.mandarRespaldo(yo.correo,db); bit(yo.nombre,'Mandó un respaldo a su correo',''); return {datos:datos()};
  }

  case 'producto': {
    exigir('productos'); var p=req.producto, old=p.id&&uno('Productos',p.id);
    if(p.id&&!old) throw new Error('Ese producto ya no existe.');
    if(!txt(p.nombre)) throw new Error('Falta el nombre del producto.');
    if(!uno('Categorias',p.categoria)) throw new Error('Escoja una categoría.');
    var mar=marcaBien(txt(p.marca,40)), igualM=db.all('Productos').filter(function(x){return x.marca&&llaveMarca(x.marca)===llaveMarca(mar);})[0]; if(igualM) mar=marcaBien(igualM.marca);
    var fic=old?old.ficha||'':''; if(p.ficha&&typeof p.ficha==='object'){ var ff={}, nf0=0; for(var kf in p.ficha) if(/^[a-z0-9]{1,15}$/.test(kf)&&nf0<40&&!vacio(p.ficha[kf])){ ff[kf]=txt(p.ficha[kf],120); nf0++; } fic=JSON.stringify(ff); }
    var n={id:old?old.id:'P'+env.id(),categoria:p.categoria,nombre:txt(p.nombre,140),marca:mar,modelo:txt(p.modelo,60),tipo:txt(p.tipo,40),resolucion:txt(p.resolucion,20),tecnologia:txt(p.tecnologia,40),ir:txt(p.ir,20),unidad:txt(p.unidad,20)||'Unidad',
      costo:puede('ganancias')?num(p.costo):(old?old.costo:''),precio:num(p.precio),proveedor:puede('ganancias')?txt(p.proveedor,60):(old?old.proveedor:''),nota:txt(p.nota,300),activo:p.activo==='no'?'no':'si',actualizado:sello,por:yo.nombre,codigo:puede('ganancias')&&p.codigo!==undefined?txt(p.codigo,60):(old?old.codigo||'':''),ficha:fic,fotos:old?old.fotos||'':''};
    if(puede('ganancias')) n.proveedor=mismoProv(n.proveedor);
    if(old) var antes={costo:old.costo,precio:old.precio};
    var ofe=puede('ganancias')&&!vacio(n.costo)&&n.proveedor&&(!old||String(old.costo)!==String(n.costo)||provBien(old.proveedor)!==n.proveedor||p.cot_numero); db.upsert('Productos',n);
    if(ofe) ponerCosto(n.id,n.proveedor,n.costo,fechaOk(p.cot_fecha),txt(p.cot_numero,40),'');
    if(!old||String(antes.precio)!==String(n.precio)||String(antes.costo)!==String(n.costo)) precioNuevo(n,antes,yo.nombre,'App');
    bit(yo.nombre,old?(n.activo==='no'&&old.activo!=='no'?'Ocultó un producto':'Editó un producto'):'Agregó un producto',n.nombre+(old&&String(antes.precio)!==String(n.precio)?': L '+(vacio(antes.precio)?'sin precio':antes.precio)+' a L '+(vacio(n.precio)?'sin precio':n.precio):''));
    return {id:n.id,datos:datos()};
  }
  case 'costo': {
    exigir('productos'); exigir('ganancias'); var pc=uno('Productos',req.id), vc=num(req.costo), pr0=mismoProv(txt(req.proveedor,60)); if(!pc) throw new Error('Ese producto ya no existe.'); if(!pr0) throw new Error('Escoja el proveedor.'); if(!vc) throw new Error('Falta el costo.');
    ponerCosto(pc.id,pr0,vc,fechaOk(req.fecha),txt(req.numero,40),''); if(vacio(pc.costo)) usarCosto(pc,vc,pr0,'Proveedor'); bit(yo.nombre,'Anotó un costo de proveedor',pc.nombre+' · '+pr0+' · L '+vc.toFixed(2)); return {datos:datos()};
  }
  case 'costo_usar': {
    exigir('productos'); exigir('ganancias'); var cu=uno('Costos',req.id), pu=cu&&uno('Productos',cu.producto_id); if(!pu) throw new Error('Ese costo ya no existe.');
    usarCosto(pu,num(cu.costo),provBien(cu.proveedor),'Proveedor'); bit(yo.nombre,'Cambió el costo de un producto',pu.nombre+' · '+provBien(cu.proveedor)+' · L '+num(cu.costo).toFixed(2)); return {datos:datos()};
  }
  case 'compra': {
    exigir('productos'); exigir('ganancias'); var co=req.compra||{}, pvc=mismoProv(txt(co.proveedor,60)), nco=txt(co.numero,40), fco=fechaOk(co.fecha), lco=(req.lineas||[]).slice(0,80), nuevos=0, puestos=0, gua=[];
    if(!pvc) throw new Error('Escoja el proveedor.'); if(!lco.length) throw new Error('No hay productos para guardar.');
    if(nco&&!req.forzar&&db.all('Compras').some(function(x){return x.activo!=='no'&&llaveMarca(provBien(x.proveedor))===llaveMarca(pvc)&&x.numero===nco;})) throw new Error('Ya hay una cotización de ese proveedor con ese número.');
    /* primero se revisa todo; si algo está mal, no se guarda nada a medias */
    lco.forEach(function(l){ if(!num(l.c)) throw new Error('Falta el costo de "'+txt(l.t,60)+'".'); if(l.p?!uno('Productos',l.p):(!l.nuevo||!txt(l.nuevo.nombre)||!uno('Categorias',l.nuevo.categoria))) throw new Error('Revise el producto "'+txt(l.t,60)+'".'); });
    var idc='O'+env.id();
    lco.forEach(function(l){ var c=num(l.c), px=l.p&&uno('Productos',l.p), w=l.nuevo;
      if(!px){ var mg=uno('Categorias',w.categoria).margen; px={id:'P'+env.id(),categoria:w.categoria,nombre:txt(w.nombre,140),marca:marcaBien(txt(w.marca,40)),modelo:txt(l.m||w.modelo,60),tipo:txt(w.tipo,40),resolucion:txt(w.resolucion,20),tecnologia:txt(w.tecnologia,40),ir:txt(w.ir,20),unidad:txt(w.unidad,20)||'Unidad',costo:c,precio:vacio(mg)?'':conGanancia(c,mg),proveedor:pvc,nota:'',activo:'si',actualizado:sello,por:yo.nombre,codigo:txt(w.codigo,40),ficha:'',fotos:''}; db.upsert('Productos',px); precioNuevo(px,null,yo.nombre,'Cotización de '+pvc); nuevos++; }
      else { var cam=false; if(!px.modelo&&txt(l.m)){ px.modelo=txt(l.m,60); cam=true; }
        if(req.poner!=='no'&&(vacio(px.costo)||req.poner==='todos'||c<Number(px.costo)||provBien(px.proveedor)===pvc)){ if(String(px.costo)!==String(c)||provBien(px.proveedor)!==pvc){ usarCosto(px,c,pvc,'Cotización de '+pvc); puestos++; cam=false; } } if(cam) db.upsert('Productos',px); }
      ponerCosto(px.id,pvc,c,fco,nco,idc); gua.push({p:px.id,t:txt(l.t,120),m:txt(l.m,60),q:num(l.q)||1,c:c}); });
    db.append('Compras',{id:idc,proveedor:pvc,numero:nco,fecha:fco,paginas:'',lineas:JSON.stringify(gua).slice(0,45000),creado:sello,por:yo.nombre,activo:'si'}); bit(yo.nombre,'Subió una cotización de proveedor',pvc+(nco?' · '+nco:'')+' · '+gua.length+' producto(s)'+(nuevos?', '+nuevos+' nuevo(s)':'')); return {id:idc,nuevos:nuevos,puestos:puestos,datos:datos()};
  }
  case 'compra_pagina': {
    exigir('productos'); exigir('ganancias'); var cp=uno('Compras',req.id), ck0=String(req.foto_id||''), ci=String(req.img||''), cl0; if(!cp) throw new Error('Esa cotización ya no existe.'); cl0=lista(cp.paginas); if(!/^F[a-z0-9]{6,24}$/.test(ck0)) throw new Error('No se pudo guardar la hoja.'); if(cl0.indexOf(ck0)>=0) return sal({id:cp.id});
    if(cl0.length>=8) throw new Error('Caben 8 hojas por cotización.'); if(!imagenOk(ci,268000)) throw new Error('Esa hoja no se pudo guardar.'); db.ponerImagen({id:ck0,cot_id:cp.id,tipo:'compra',fecha:sello,por:yo.nombre},ci); cl0.push(ck0); cp.paginas=cl0.join(','); db.upsert('Compras',cp); return sal({id:cp.id});
  }
  case 'compra_paginas': {
    exigir('ganancias'); var cw=uno('Compras',req.id), cwo={}; if(!cw) throw new Error('Esa cotización ya no existe.'); lista(cw.paginas).forEach(function(k){ if(!req.faltan||req.faltan.indexOf(k)>=0){ var g=db.verImagen(k); if(g) cwo[k]=g; } }); return {imgs:cwo};
  }
  case 'compra_eliminar': {
    exigir('eliminar'); exigir('productos'); exigir('ganancias'); var cx=uno('Compras',req.id); if(!cx||cx.activo==='no') throw new Error('Esa cotización ya no existe.'); cx.activo='no'; db.upsert('Compras',cx);
    db.all('Costos').slice().forEach(function(c){ if(c.compra_id===cx.id){ c.proveedor=''; db.upsert('Costos',c); } }); bit(yo.nombre,'Eliminó una cotización de proveedor',cx.proveedor+(cx.numero?' · '+cx.numero:'')); return {datos:datos()};
  }
  case 'prod_foto': {
    exigir('productos'); var pf0=uno('Productos',req.id), pk=String(req.foto_id||''), pi=String(req.img||''), pl; if(!pf0) throw new Error('Ese producto ya no existe.');
    pl=lista(pf0.fotos); if(!/^F[a-z0-9]{6,24}$/.test(pk)) throw new Error('No se pudo guardar la foto.'); if(pl.indexOf(pk)>=0) return sal({id:pf0.id});
    if(pl.length>=MAX_FOTOS_PROD) throw new Error('Caben '+MAX_FOTOS_PROD+' fotos por producto.'); if(!imagenOk(pi,130000)) throw new Error('Esa foto no se pudo usar. Pruebe con otra.');
    db.ponerImagen({id:pk,cot_id:pf0.id,tipo:'producto',fecha:sello,por:yo.nombre},pi); pl.push(pk); pf0.fotos=pl.join(','); db.upsert('Productos',pf0); if(pl.length===1||req.primera) bit(yo.nombre,'Le puso fotos a un producto',pf0.nombre); return sal({id:pf0.id});
  }
  case 'prod_foto_quitar': {
    exigir('productos'); var pq=uno('Productos',req.id); if(!pq||lista(pq.fotos).indexOf(req.foto_id)<0) throw new Error('Esa foto ya no existe.');
    pq.fotos=lista(pq.fotos).filter(function(x){return x!==req.foto_id;}).join(','); db.upsert('Productos',pq); db.quitarImagen(req.foto_id); bit(yo.nombre,'Quitó una foto de un producto',pq.nombre); return {datos:datos()};
  }
  case 'prod_fotos': {
    var pv=uno('Productos',req.id), po={}; if(!pv) throw new Error('Ese producto ya no existe.');
    lista(pv.fotos).forEach(function(k){ if(!req.faltan||req.faltan.indexOf(k)>=0){ var g=db.verImagen(k); if(g) po[k]=g; } }); return {imgs:po};
  }
  case 'categoria': {
    exigir('productos'); var nom=txt(req.nombre,40); if(!nom) throw new Error('Falta el nombre de la categoría.');
    var ya=db.all('Categorias').filter(function(c){return c.nombre.toLowerCase()===nom.toLowerCase();})[0];
    if(ya) return {id:ya.id,datos:datos()};
    var c0={id:'C'+env.id(),nombre:nom,orden:db.all('Categorias').length+1,activo:'si',margen:''}; db.upsert('Categorias',c0); bit(yo.nombre,'Agregó una categoría',nom);
    return {id:c0.id,datos:datos()};
  }
  case 'margenes': {
    exigir('ganancias'); exigir('productos'); var cam=[], tocados=0;
    db.all('Categorias').slice().forEach(function(c){
      if(req.margenes&&c.id in req.margenes){ var m=num(req.margenes[c.id]); if(m>1000) throw new Error('Ese porcentaje es demasiado alto.');
        if(String(m)!==String(c.margen)){ cam.push(c.nombre+': '+(vacio(c.margen)?'sin %':c.margen+'%')+' a '+(m===''?'sin %':m+'%')); c.margen=m; db.upsert('Categorias',c); } }
      if(req.aplicar===c.id&&!vacio(c.margen)) db.all('Productos').slice().forEach(function(p){ if(p.categoria!==c.id||vacio(p.costo)) return; var pn=conGanancia(p.costo,c.margen); if(pn===p.precio) return;
        var an={costo:p.costo,precio:p.precio}; p.precio=pn; p.actualizado=sello; p.por=yo.nombre; db.upsert('Productos',p); precioNuevo(p,an,yo.nombre,'Porcentaje '+c.margen+'%'); tocados++; });
    });
    if(cam.length) bit(yo.nombre,'Cambió porcentajes de ganancia',cam.join(' · ')); if(tocados) bit(yo.nombre,'Aplicó el porcentaje a los precios',uno('Categorias',req.aplicar).nombre+': '+tocados+' producto(s)');
    return {tocados:tocados,datos:datos()};
  }
  case 'cotizacion': {
    exigir('cotizar'); var q=req.cotizacion, v=q.id&&uno('Cotizaciones',q.id), nueva=!!q.nueva&&/^Q[a-z0-9]{6,24}$/.test(q.id||'');
    /* si se cortó la señal a medio guardar y se manda otra vez, no se duplica */
    if(v&&(nueva||(req.op&&v.ultop===req.op))) return salCot(v);
    if(q.id&&!nueva&&(!v||v.estado==='eliminada')) throw new Error('Esa cotización ya no existe.');
    if(v&&q.actualizado!==v.actualizado&&!req.forzar) chocan();
    if(!txt(q.cliente)) throw new Error('Falta el nombre del cliente.');
    if(!q.lineas||!q.lineas.length) throw new Error('Agregue al menos un producto.');
    var viejas={}; if(v) JSON.parse(v.lineas).forEach(function(l){ viejas[l.uid]=l; });
    var ls=q.lineas.map(function(l){
      var cant=num(l.cant), pr=num(l.precio); if(!cant) throw new Error('La cantidad de "'+txt(l.nombre,60)+'" debe ser mayor que cero.'); if(pr==='') throw new Error('Falta el precio de "'+txt(l.nombre,60)+'".');
      var prod=l.producto_id&&uno('Productos',l.producto_id), costo;
      if(puede('ganancias')){ costo=num(l.costo); if(costo===''&&prod) costo=prod.costo; } else costo=viejas[l.uid]?viejas[l.uid].costo:(prod?prod.costo:'');
      return {uid:txt(l.uid,30)||env.id(),producto_id:txt(l.producto_id,30),categoria:txt(l.categoria,30),nombre:txt(l.nombre,200),marca:txt(l.marca,80),resolucion:txt(l.resolucion,20),ir:txt(l.ir,20),unidad:txt(l.unidad,20),cant:cant,precio:pr,costo:costo,isv:l.isv==='no'?'no':'si'};
    });
    var nombre=txt(q.cliente,100), tel=txt(q.telefono,30);
    var vivos=db.all('Clientes').filter(function(c){return c.activo!=='no';});
    var cl=vivos.filter(function(c){return q.cliente_id&&c.id===q.cliente_id;})[0]||vivos.filter(function(c){return c.nombre.toLowerCase()===nombre.toLowerCase()&&(!tel||!c.telefono||String(c.telefono).replace(/\D/g,'')===tel.replace(/\D/g,''));})[0];
    var kid=/^K[a-z0-9]{6,24}$/.test(req.kid||'')&&!uno('Clientes',req.kid)?req.kid:'K'+env.id();
    var cn={id:cl?cl.id:kid,nombre:nombre,telefono:tel,direccion:txt(q.direccion,200),contacto:txt(q.contacto,100),actualizado:sello,por:yo.nombre,mapa:cl?cl.mapa||'':'',activo:'si'};
    db.upsert('Clientes',cn);
    var t=totales(ls,q.con_isv!=='no'), usados={}; db.all('Cotizaciones').forEach(function(c){usados[c.numero]=1;});
    var fecha=v?v.fecha:fechaHN(ahora), vence=v?v.vence:fechaHN(new Date(ahora.getTime()+VIGENCIA_DIAS*86400000));
    var pedido=txt(req.numero,20), numero=v?v.numero:/^TV-\d[A-L]-\d{4}[A-Z0-9]{1,3}$/.test(pedido)&&!usados[pedido]?pedido:correlativo(ahora,usados);
    /* sello único para detectar cambios cruzados */
    var o={id:v?v.id:(nueva?q.id:'Q'+env.id()),numero:numero,fecha:fecha,vence:vence,cliente_id:cn.id,cliente:nombre,telefono:tel,direccion:cn.direccion,contacto:cn.contacto,estado:v?v.estado:'pendiente',con_isv:q.con_isv==='no'?'no':'si',subtotal:t.subtotal,impuesto:t.impuesto,total:t.total,costo_total:t.costo,vendedor:v?v.vendedor:yo.nombre,lineas:JSON.stringify(ls),unitario:q.unitario==='no'?'no':'si',creado:v?v.creado:sello,actualizado:marca(),por:yo.nombre,
      fotos:v?v.fotos||'':'',seguido:v?v.seguido||'':'',avisado:v?v.avisado||'':'',ultop:txt(req.op,30),
      instalado:v?v.instalado||'':'',gar_eq:v?v.gar_eq||'':'',gar_mo:v?v.gar_mo||'':'',plan:q.plan===undefined?(v?v.plan||'':''):planLimpio(q.plan)};
    if(o.lineas.length>45000) throw new Error('La cotización tiene demasiadas líneas.');
    db.upsert('Cotizaciones',o); bit(yo.nombre,v?'Editó una cotización':'Creó una cotización',o.numero+' · '+nombre+' · L '+o.total.toFixed(2)+tarde);
    return salCot(o);
  }
  case 'estado': {
    exigir('estados'); var w=cotViva(req.id); if(req.op&&w.ultop===req.op) return salCot(w); choque(w);
    if(['pendiente','aprobada','perdida'].indexOf(req.estado)<0) throw new Error('Estado no válido.');
    w.estado=req.estado; w.actualizado=marca(); if(req.op) w.ultop=txt(req.op,30); db.upsert('Cotizaciones',w); bit(yo.nombre,'Marcó como '+req.estado,w.numero+' · '+w.cliente+tarde); return salCot(w);
  }
  case 'instalacion': {
    exigir('estados'); var ins=cotViva(req.id), fi=txt(req.fecha,10), me=num(req.eq), mm=num(req.mo); if(req.op&&ins.ultop===req.op) return salCot(ins);
    if(fi&&(!/^\d{4}-\d{2}-\d{2}$/.test(fi)||fi>fechaHN(env.ahora))) throw new Error('Revise la fecha en que se instaló.'); if(Number(me)>120||Number(mm)>120) throw new Error('Esa garantía es demasiado larga. Póngala en meses.');
    ins.instalado=fi; ins.gar_eq=fi?String(me):''; ins.gar_mo=fi?String(mm):''; ins.actualizado=marca(); if(req.op) ins.ultop=txt(req.op,30); db.upsert('Cotizaciones',ins);
    bit(yo.nombre,fi?'Anotó la instalación':'Quitó la instalación',ins.numero+' · '+ins.cliente+(fi?' · garantía '+(me||0)+' meses en equipos y '+(mm||0)+' en mano de obra':'')+tarde); return salCot(ins);
  }
  case 'visita': {
    exigir('cotizar'); var vi=req.visita||{}, vo=uno('Visitas',vi.id), vq=vi.cot_id&&uno('Cotizaciones',vi.cot_id); if(vo&&(vo.activo==='no'||vi.nueva)) return vo.activo==='no'?(function(){ throw new Error('Esa visita ya no existe.'); })():sal({id:vo.id});
    if(vi.id&&!vo&&!(vi.nueva&&/^V[a-z0-9]{6,24}$/.test(vi.id))) throw new Error('Esa visita ya no existe.');
    var vc0=txt(vq?vq.cliente:vi.cliente,100); if(!vc0) throw new Error('Falta el cliente.'); if(!txt(vi.falla)) throw new Error('Escriba qué falló o a qué fueron.');
    var vt=['garantia','cobro','cortesia'].indexOf(vi.tipo)>=0?vi.tipo:'cobro';
    var vn={id:vo?vo.id:(vi.id||'V'+env.id()),cot_id:vq?vq.id:'',cliente_id:vq?vq.cliente_id:'',cliente:vc0,telefono:txt(vq?vq.telefono:vi.telefono,30),fecha:fechaOk(vi.fecha),falla:txt(vi.falla,300),hecho:txt(vi.hecho,600),tipo:vt,cobro:vt==='cobro'?num(vi.cobro):'',quien:txt(vi.quien,80)||yo.nombre,fotos:vo?vo.fotos||'':'',creado:vo?vo.creado:sello,por:vo?vo.por:yo.nombre,activo:'si'};
    db.upsert('Visitas',vn); bit(yo.nombre,vo?'Editó una visita':'Anotó una visita',vn.cliente+' · '+vn.falla.slice(0,120)+tarde); return sal({id:vn.id});
  }
  case 'visita_eliminar': {
    exigir('eliminar'); var ve=uno('Visitas',req.id); if(!ve||ve.activo==='no') throw new Error('Esa visita ya no existe.'); ve.activo='no'; db.upsert('Visitas',ve); bit(yo.nombre,'Eliminó una visita',ve.cliente+' · '+ve.fecha); return {datos:datos()};
  }
  case 'visita_foto': {
    exigir('cotizar'); var vf=uno('Visitas',req.id), vk=String(req.foto_id||''), vm=String(req.img||''), vl; if(!vf||vf.activo==='no') throw new Error('Esa visita ya no existe.');
    vl=lista(vf.fotos); if(!/^F[a-z0-9]{6,24}$/.test(vk)) throw new Error('No se pudo guardar la foto.'); if(vl.indexOf(vk)>=0) return sal({id:vf.id});
    if(vl.length>=MAX_FOTOS_VIS) throw new Error('Caben '+MAX_FOTOS_VIS+' fotos por visita.'); if(!imagenOk(vm,130000)) throw new Error('Esa foto no se pudo usar. Pruebe con otra.');
    db.ponerImagen({id:vk,cot_id:vf.id,tipo:'visita',fecha:sello,por:yo.nombre},vm); vl.push(vk); vf.fotos=vl.join(','); db.upsert('Visitas',vf); return sal({id:vf.id});
  }
  case 'visita_fotos': {
    var vv=uno('Visitas',req.id), vg={}; if(!vv||vv.activo==='no') throw new Error('Esa visita ya no existe.'); lista(vv.fotos).forEach(function(k){ if(!req.faltan||req.faltan.indexOf(k)>=0){ var g=db.verImagen(k); if(g) vg[k]=g; } }); return {imgs:vg};
  }
  case 'seguimiento': {
    exigir('cotizar'); var sg=cotViva(req.id); sg.seguido=fechaHN(ahora); db.upsert('Cotizaciones',sg); bit(yo.nombre,'Le dio seguimiento a',sg.numero+' · '+sg.cliente+tarde); return salCot(sg);
  }
  case 'foto_nueva': {
    exigir('cotizar'); var fc=cotViva(req.id), fid=String(req.foto_id||''), im=String(req.img||''), fl=lista(fc.fotos);
    if(!/^F[a-z0-9]{6,24}$/.test(fid)) throw new Error('No se pudo guardar la foto.'); if(fl.indexOf(fid)>=0) return salCot(fc);
    if(fl.length>=MAX_FOTOS) throw new Error('Caben '+MAX_FOTOS+' fotos por cotización.'); if(!env.local&&!imagenOk(im,130000)) throw new Error('Esa foto no se pudo usar. Pruebe con otra.');
    if(db.ponerImagen) db.ponerImagen({id:fid,cot_id:fc.id,tipo:'foto',fecha:sello,por:yo.nombre},im);
    fl.push(fid); fc.fotos=fl.join(','); db.upsert('Cotizaciones',fc); var bf=db.all('Bitacora').slice(-1)[0], df=fc.numero+' · '+fc.cliente+' · ', nf=1; /* varias fotos seguidas van en un solo renglón */
    if(bf&&bf.usuario===yo.nombre&&bf.accion==='Agregó fotos del lugar'&&bf.detalle.indexOf(df)===0){ nf=(parseInt(bf.detalle.slice(df.length),10)||0)+1; bf.detalle=df+nf+' fotos'+tarde; db.upsert('Bitacora',bf); } else bit(yo.nombre,'Agregó fotos del lugar',df+'1 foto'+tarde); return salCot(fc);
  }
  case 'foto_quitar': {
    exigir('cotizar'); var fq=cotViva(req.id), fz=lista(fq.fotos); if(fz.indexOf(req.foto_id)<0) throw new Error('Esa foto ya no existe.');
    fq.fotos=fz.filter(function(x){return x!==req.foto_id;}).join(','); db.upsert('Cotizaciones',fq); if(db.quitarImagen) db.quitarImagen(req.foto_id); bit(yo.nombre,'Quitó una foto del lugar',fq.numero+' · '+fq.cliente); return salCot(fq);
  }
  case 'fotos': {
    var fv=cotViva(req.id), ids=lista(fv.fotos), imgs={};
    ids.forEach(function(k){ if(!req.faltan||req.faltan.indexOf(k)>=0){ var g=db.verImagen(k); if(g) imgs[k]=g; } }); return {imgs:imgs};
  }
  case 'cliente': {
    exigir('cotizar'); var ce=req.cliente||{}, cv=uno('Clientes',ce.id); if(!cv||cv.activo==='no') throw new Error('Ese cliente ya no existe.');
    if(!txt(ce.nombre)) throw new Error('Falta el nombre del cliente.'); var cambio=[], ant=cv.nombre, nv={nombre:txt(ce.nombre,100),telefono:txt(ce.telefono,30),direccion:txt(ce.direccion,200),contacto:txt(ce.contacto,100),mapa:mapaLimpio(ce.mapa)};
    [['nombre','nombre'],['telefono','teléfono'],['direccion','dirección'],['contacto','contacto'],['mapa','ubicación']].forEach(function(k){ if(String(cv[k[0]]||'')!==nv[k[0]]){ cambio.push(k[1]); cv[k[0]]=nv[k[0]]; } });
    cv.actualizado=sello; cv.por=yo.nombre; db.upsert('Clientes',cv); bit(yo.nombre,'Editó un cliente',ant+(cambio.length?': '+cambio.join(', '):'')+tarde); return sal({id:cv.id});
  }
  case 'cliente_eliminar': {
    exigir('eliminar'); var ck=uno('Clientes',req.id); if(!ck||ck.activo==='no') throw new Error('Ese cliente ya no existe.');
    ck.activo='no'; ck.actualizado=sello; ck.por=yo.nombre; db.upsert('Clientes',ck); bit(yo.nombre,'Eliminó un cliente',ck.nombre); return {datos:datos()};
  }
  case 'eliminar': {
    exigir('eliminar'); var z=cotViva(req.id);
    z.estado='eliminada'; db.upsert('Cotizaciones',z); bit(yo.nombre,'Eliminó una cotización',z.numero+' · '+z.cliente); return {datos:datos()};
  }
  case 'permisos': {
    if(!admin) throw new Error('Solo Javi puede cambiar permisos.');
    var b=uno('Usuarios',req.id); if(!b||b.rol==='admin') throw new Error('Ese usuario no se puede cambiar.');
    b.permisos=(req.permisos||[]).filter(function(x){return PERMISOS.indexOf(x)>=0;}).join(','); b.activo=req.activo==='no'?'no':'si'; db.upsert('Usuarios',b);
    bit(yo.nombre,'Cambió permisos',b.nombre+': '+(b.activo==='no'?'sin acceso':(b.permisos||'solo ver'))); return {datos:datos()};
  }
  case 'perfil': {
    var pf=req.perfil||{}, foto=String(req.foto||'');
    if(foto&&(foto.length>45000||!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(foto))) throw new Error('Esa foto no se pudo usar. Pruebe con otra en JPG o PNG.');
    /* datos sueltos del perfil: así se pueden agregar opciones nuevas sin cambiar este archivo */
    var lim={}, nk=0; for(var kp in pf) if(/^[a-z]{2,15}$/.test(kp)&&nk<25&&!vacio(pf[kp])){ lim[kp]=txt(pf[kp],120); nk++; }
    yo.perfil=JSON.stringify(lim);
    yo.foto=foto; db.upsert('Usuarios',yo); bit(yo.nombre,'Cambió su perfil',''); return {datos:datos()};
  }
  case 'cerrar_sesion': {
    var cs=uno('Sesiones',req.id); if(!cs||cs.usuario!==yo.id) throw new Error('Esa sesión ya no existe.');
    cs.activa='no'; db.upsert('Sesiones',cs); bit(yo.nombre,'Cerró una sesión',cs.dispositivo); return cs.id===ses.id?{}:{datos:datos()};
  }
  case 'cerrar_otras': { var nc=cerrarSesiones(yo.id,ses.id); bit(yo.nombre,'Cerró sus otras sesiones',nc+' equipo(s)'); return {datos:datos()}; }
  case 'usuario_nuevo': {
    if(!admin) throw new Error('Solo Javi puede agregar usuarios.');
    var nu=txt(req.nombre,40), iu=txt(req.usuario,30).toLowerCase(); if(!nu) throw new Error('Falta el nombre.');
    if(!/^[a-z0-9._-]{3,30}$/.test(iu)) throw new Error('El usuario va sin espacios ni tildes, con 3 letras o más.');
    if(uno('Usuarios',iu)) throw new Error('Ese usuario ya existe.');
    var cl0=txt(req.nueva,60)||env.id().slice(0,10); if(cl0.length<6) throw new Error('Póngale al menos 6 caracteres.');
    var ux={id:iu,nombre:nu,rol:'ayudante',permisos:'cotizar',activo:'si',correo:'',restablecer:''}; ponerClave(ux,cl0,'si'); db.upsert('Usuarios',ux); bit(yo.nombre,'Agregó un usuario',nu);
    return {clave:cl0,usuario:iu,datos:datos()};
  }
  case 'reiniciar_clave': {
    if(!admin) throw new Error('Solo Javi puede hacer esto.');
    var r=uno('Usuarios',req.id); if(!r) throw new Error('Usuario no encontrado.');
    var tmp=txt(req.nueva,60)||env.id().slice(0,10); if(tmp.length<6) throw new Error('Póngale al menos 6 caracteres.'); ponerClave(r,tmp,'si'); r.restablecer=''; db.upsert('Usuarios',r); env.limpio(r.id); cerrarSesiones(r.id); bit(yo.nombre,'Le puso contraseña temporal a',r.nombre); return {clave:tmp,datos:datos()};
  }}
  throw new Error('Acción desconocida.');
}

/* ===== Conexión con Google Sheets ===== */
function doGet(){ return ContentService.createTextOutput('TekVision en linea'); }
function doPost(e){
  var candado=LockService.getScriptLock(), r;
  try{ candado.waitLock(20000); var db=abrirHoja_(); r={ok:true,r:atender(JSON.parse(e.postData.contents),db,entorno_())}; SpreadsheetApp.flush(); }
  catch(err){ r={ok:false,error:String(err.message||err),codigo:err.codigo||''}; }
  finally{ candado.releaseLock(); }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
var APP='https://javi3076.github.io/tekvision-cotizador/';
/* EL RELOJ: póngale un activador diario a esta función (de 8 a 9 a. m.) y los correos salen aunque nadie abra la app */
function AVISOS_DIARIOS(){
  var candado=LockService.getScriptLock(); candado.waitLock(30000);
  try{ var db=abrirHoja_(), env=entorno_(); PropertiesService.getScriptProperties().setProperty('RELOJ',horaHN(new Date())); env.tocaAviso(true); respaldoSemanal(db,env); mandarAvisos(db,env); SpreadsheetApp.flush(); }
  finally{ candado.releaseLock(); }
}
function abrirHoja_(){
  var libro=SpreadsheetApp.getActiveSpreadsheet(), mem={};
  function hoja(t){ var h=libro.getSheetByName(t); if(!h){ h=libro.insertSheet(t); h.appendRow(TABLAS[t]); h.setFrozenRows(1); } return h; }
  function leer(c,v){
    if(Object.prototype.toString.call(v)==='[object Date]') return Utilities.formatDate(v,'America/Tegucigalpa',(c==='fecha'||c==='vence')&&v.getHours()+v.getMinutes()===0?'yyyy-MM-dd':'yyyy-MM-dd HH:mm');
    if(NUMERICOS.indexOf(c)>=0){ if(v==='') return ''; if(typeof v==='number') return v; var x=String(v).replace(/[L\s]/g,''), k=x.lastIndexOf(','), q=x.lastIndexOf('.'); x=(k>q&&/,\d{1,2}$/.test(x))?x.replace(/\./g,'').replace(',','.'):x.replace(/,/g,''); var n=Number(x); return isFinite(n)?n:''; }
    return String(v);
  }
  function cargar(t){
    if(mem[t]) return mem[t]; var d=hoja(t).getDataRange().getValues(), cab=d.shift(), out=[];
    /* si el código trae columnas nuevas, se agregan solas a la hoja */
    var faltan=TABLAS[t].filter(function(c){return cab.indexOf(c)<0;}); if(faltan.length){ var h=hoja(t), sobra=cab.length+faltan.length-h.getMaxColumns(); if(sobra>0) h.insertColumnsAfter(h.getMaxColumns(),sobra); h.getRange(1,cab.length+1,1,faltan.length).setValues([faltan]); cab=cab.concat(faltan); }
    d.forEach(function(f,i){ if(f.join('')==='') return; var o={}; TABLAS[t].forEach(function(c){ var k=cab.indexOf(c); o[c]=k<0?'':leer(c,f[k]); }); out.push({fila:i+2,o:o}); });
    return mem[t]={cab:cab,filas:out,fin:d.length+1};
  }
  function escribir(t,m,fila,o){
    var h=hoja(t); if(fila>h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(),200);
    var r=h.getRange(fila,1,1,m.cab.length);
    r.setNumberFormats([m.cab.map(function(c){return NUMERICOS.indexOf(c)>=0?'0.00':'@';})]);
    r.setValues([m.cab.map(function(c){ var v=o[c]; if(vacio(v)) return ''; return typeof v==='string'&&/^[=+]/.test(v)?"'"+v:v; })]);
  }
  return {
    all:function(t){ return cargar(t).filas.map(function(x){return x.o;}); },
    append:function(t,o){ var m=cargar(t); m.fin++; m.filas.push({fila:m.fin,o:o}); escribir(t,m,m.fin,o); },
    upsert:function(t,o){ var m=cargar(t); for(var i=0;i<m.filas.length;i++) if(m.filas[i].o.id===o.id){ m.filas[i].o=o; escribir(t,m,m.filas[i].fila,o); return; } this.append(t,o); },
    /* las fotos pesan: se busca solo la fila que toca, sin leer toda la pestaña */
    ponerImagen:function(o,img){ var h=hoja('Fotos'), f=filaImagen(h,o.id)||h.getLastRow()+1; if(f>h.getMaxRows()) h.insertRowsAfter(h.getMaxRows(),100); var r=h.getRange(f,1,1,11), a='@'; r.setNumberFormats([[a,a,a,a,a,a,a,a,a,a,a]]); r.setValues([[o.id,o.cot_id,o.tipo,o.fecha,o.por].concat([0,1,2,3,4,5].map(function(i){return img.slice(i*45000,(i+1)*45000);}))]); },
    verImagen:function(id){ var h=hoja('Fotos'), f=filaImagen(h,id); return f?h.getRange(f,6,1,6).getValues()[0].join(''):''; },
    quitarImagen:function(id){ var h=hoja('Fotos'), f=filaImagen(h,id); if(f) h.deleteRow(f); }
  };
  function filaImagen(h,id){ var n=h.getLastRow(); if(n<2) return 0; var v=h.getRange(2,1,n-1,1).getValues(); for(var i=0;i<v.length;i++) if(v[i][0]===id) return i+2; return 0; }
}
function hex_(b){ return b.map(function(x){return ('0'+(x&255).toString(16)).slice(-2);}).join(''); }
function entorno_(){
  var props=PropertiesService.getScriptProperties(), cache=CacheService.getScriptCache(), secreto=props.getProperty('SECRETO');
  if(!secreto){ secreto=Utilities.getUuid()+Utilities.getUuid(); props.setProperty('SECRETO',secreto); }
  function firma(s){ return hex_(Utilities.computeHmacSha256Signature(s,secreto)); }
  return {
    ahora:new Date(), id:function(){ return Utilities.getUuid().replace(/-/g,'').slice(0,12); },
    hash:function(clave,sal){ var h=sal+clave; for(var i=0;i<300;i++) h=hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,h+sal,Utilities.Charset.UTF_8)); return h; },
    firmar:function(u,sid){ var s=u.id+'|'+(Date.now()+30*86400000)+'|'+u.hash.slice(0,12)+'|'+sid; return s+'|'+firma(s); },
    leerToken:function(t,usuario){ var p=String(t||'').split('|'); if(p.length!==5||firma(p.slice(0,4).join('|'))!==p[4]||Number(p[1])<Date.now()) return null; var u=usuario(p[0]); this.sid=p[3]; return u&&u.activo!=='no'&&u.hash.slice(0,12)===p[2]?u:null; },
    bloqueado:function(id){ return Number(cache.get('f_'+id)||0)>=5; },
    fallo:function(id){ cache.put('f_'+id,String(Number(cache.get('f_'+id)||0)+1),900); },
    limpio:function(id){ cache.remove('f_'+id); },
    guardar:function(k,v){ if(v) cache.put(k,v,900); else cache.remove(k); }, sacar:function(k){ return cache.get(k); },
    relojFecha:function(){ return props.getProperty('RELOJ')||''; },
    /* una vez al día, desde las 8 de la mañana */
    tocaAviso:function(ya){ var h=hn(new Date()), d=fechaHN(new Date()); if(!ya&&(h.h<8||props.getProperty('AVISO_DIA')===d)) return false; props.setProperty('AVISO_DIA',d); return true; },
    correoAviso:function(para,lista){
      function e(v){ return String(vacio(v)?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
      function l(n){ return 'L '+Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g,','); }
      function f(d){ return d.split('-').reverse().join('-'); }
      var uno=lista.length===1, x=lista[0];
      MailApp.sendEmail({to:para.join(','),name:'TekVisión',subject:uno?(x.n==='5'?x.t+' la cotización de '+x.c.cliente:'La cotización de '+x.c.cliente+' sigue sin respuesta'):lista.length+' cotizaciones esperan respuesta',
        body:lista.map(function(y){return y.t+': '+y.c.cliente+' · '+y.c.numero+' · '+l(y.c.total)+'\n'+APP+'?ver='+y.c.id;}).join('\n\n')+'\n\nÁbrala y toque «Escribirle por WhatsApp». El mensaje ya va escrito.',
        htmlBody:'<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#14222f"><div style="background:#1a3a5c;color:#fff;padding:14px 18px;border-bottom:4px solid #e87722;font-size:19px"><b>TekVisión</b></div>'+lista.map(function(y){return '<div style="padding:16px 18px;border-bottom:1px solid #cdd7e1"><p style="margin:0;color:#8a4a00;font-weight:bold">'+e(y.t)+'</p><p style="margin:6px 0;font-size:19px"><b>'+e(y.c.cliente)+'</b></p><p style="margin:0 0 14px">'+e(y.c.numero)+' · '+l(y.c.total)+'<br>Hecha el '+f(y.c.fecha)+' por '+e(y.c.vendedor)+'. Válida hasta el '+f(y.c.vence)+'.</p><a href="'+APP+'?ver='+encodeURIComponent(y.c.id)+'" style="display:inline-block;background:#e87722;color:#1b0d00;font-weight:bold;padding:13px 20px;border-radius:9px;text-decoration:none">Abrir la cotización</a></div>';}).join('')+'<p style="padding:0 18px;color:#52616f;font-size:14px">Ahí toque «Escribirle por WhatsApp»: el mensaje ya va escrito. Al escribirle, o al marcarla como aprobada o que no se hizo, ya no llegan más correos de esa cotización.</p></div>'});
    },
    /* respaldo semanal: sale solo cuando alguien abre la app y ya pasaron 7 días */
    respaldoFecha:function(){ return props.getProperty('RESPALDO')||''; },
    tocaRespaldo:function(){ return Date.now()>Number(props.getProperty('RESPALDO_SIG')||0); },
    respaldoFallo:function(){ props.setProperty('RESPALDO_SIG',String(Date.now()+12*3600000)); },
    mandarRespaldo:function(a,db){
      var dia=fechaHN(new Date()), arch=['Clientes','Cotizaciones','Productos','Historial_Precios','Categorias','Costos','Compras','Visitas','Bitacora'].map(function(t){
        var f=[TABLAS[t]].concat(db.all(t).map(function(o){return TABLAS[t].map(function(c){return o[c];});}));
        return Utilities.newBlob('\ufeff'+f.map(function(r){return r.map(function(v){ v=String(vacio(v)?'':v); if(/^[=+@]/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"'; }).join(',');}).join('\r\n'),'text/csv',t+'.csv'); });
      MailApp.sendEmail({to:a,name:'TekVisión',subject:'Respaldo de TekVision '+dia,body:'Aquí va la copia de sus clientes, cotizaciones, productos, precios e historial, hasta hoy '+dia+'.\n\nGuárdela. Cada archivo se abre con Excel. No lleva contraseñas ni las fotos.',attachments:[Utilities.zip(arch,'Respaldo TekVision '+dia+'.zip')]});
      props.setProperty('RESPALDO',horaHN(new Date())); props.setProperty('RESPALDO_SIG',String(Date.now()+7*86400000));
    },
    codigo:function(){ return String(parseInt(Utilities.getUuid().replace(/-/g,'').slice(0,8),16)%1000000+1000000).slice(1); },
    correo:function(a,cod,nombre){ MailApp.sendEmail({to:a,name:'TekVisión',subject:'Código para recuperar su contraseña de TekVisión',body:'Hola '+nombre+':\n\nSu código es '+cod+'\n\nVence en 15 minutos. Si usted no lo pidió, ignore este correo.'}); }
  };
}
/* SI JAVI PIERDE LA CONTRASEÑA Y TAMBIÉN EL CORREO: ejecute esto. Solo el dueño de la hoja puede. */
function RECUPERAR_JAVI(){
  var db=abrirHoja_(), env=entorno_(), u=db.all('Usuarios').filter(function(x){return x.id==='javi';})[0], c=env.id().slice(0,10);
  u.sal=env.id()+env.id(); u.hash=env.hash(c,u.sal); u.temporal='si'; u.activo='si'; db.upsert('Usuarios',u); env.limpio('javi'); Logger.log('Clave temporal de javi: '+c);
}
/* EJECUTE ESTO UNA SOLA VEZ: crea los dos usuarios y muestra sus claves temporales */
function INSTALAR(){
  var db=abrirHoja_(), env=entorno_(); Object.keys(TABLAS).forEach(function(t){ db.all(t); });
  [['javi','Javi','admin',''],['brayan','Brayan','socio',PERMISOS.join(',')]].forEach(function(x){
    var u=db.all('Usuarios').filter(function(y){return y.id===x[0];})[0];
    if(u&&u.hash){ Logger.log(x[1]+' ya existe, no se tocó.'); return; }
    var clave=env.id().slice(0,10), sal=env.id()+env.id();
    db.upsert('Usuarios',{id:x[0],nombre:x[1],rol:x[2],hash:env.hash(clave,sal),sal:sal,temporal:'si',permisos:x[3],activo:'si',correo:'',restablecer:''});
    Logger.log('Usuario: '+x[0]+'   Clave temporal: '+clave);
  });
  var h=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Usuarios'); if(h) h.hideSheet(); h=SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Sesiones'); if(h) h.hideSheet();
}
