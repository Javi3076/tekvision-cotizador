/* ===== Lógica de TekVisión (la misma corre en Google Sheets y en la versión de prueba) ===== */
var TABLAS = {
  Categorias: ['id','nombre','orden','activo','margen'],
  Productos: ['id','categoria','nombre','marca','modelo','tipo','resolucion','tecnologia','ir','unidad','costo','precio','proveedor','nota','activo','actualizado','por'],
  Historial_Precios: ['id','fecha','producto_id','producto','costo_antes','costo','precio_antes','precio','quien','origen'],
  Clientes: ['id','nombre','telefono','direccion','contacto','actualizado','por'],
  Cotizaciones: ['id','numero','fecha','vence','cliente_id','cliente','telefono','direccion','contacto','estado','con_isv','subtotal','impuesto','total','costo_total','vendedor','lineas','unitario','creado','actualizado','por'],
  Usuarios: ['id','nombre','rol','hash','sal','temporal','permisos','activo','correo','restablecer','perfil','foto'],
  Sesiones: ['id','usuario','dispositivo','creada','ultima','activa'],
  Bitacora: ['id','fecha','usuario','accion','detalle','dispositivo','inicio','fin']
};
var NUMERICOS = ['orden','costo','precio','costo_antes','precio_antes','subtotal','impuesto','total','costo_total','margen'];
var PERMISOS = ['cotizar','estados','productos','ganancias','eliminar','historial'];
var VERSION = 3; /* subir cuando cambie este archivo */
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
/* total de línea redondeado; el ISV sale del subtotal */
function totales(lineas, conIsv){
  var s=0,c=0,vendidoConCosto=0,sinCosto=0,g=0; /* g: lo que sí lleva ISV */
  lineas.forEach(function(l){ var t=r2(l.cant*l.precio); s+=t; if(l.isv!=='no') g+=t;
    if(vacio(l.costo)) sinCosto++; else { c+=r2(l.cant*l.costo); vendidoConCosto+=t; } });
  s=r2(s); g=conIsv?r2(g):0; var i=r2(g*ISV);
  return {subtotal:s,gravado:g,impuesto:i,total:r2(s+i),costo:r2(c),ganancia:r2(vendidoConCosto-c),sinCosto:sinCosto};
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

  function precioNuevo(p,antes,quien,origen){
    db.append('Historial_Precios',{id:env.id(),fecha:sello,producto_id:p.id,producto:p.nombre,costo_antes:antes?antes.costo:'',costo:p.costo,precio_antes:antes?antes.precio:'',precio:p.precio,quien:quien,origen:origen});
  }
  /* si alguien cambió un precio directo en la hoja (o desde el chat), queda en el historial */
  function cuadrarHistorial(){
    var ult={}; db.all('Historial_Precios').forEach(function(h){ if(!ult[h.producto_id]||h.fecha>=ult[h.producto_id].fecha) ult[h.producto_id]=h; });
    var mg={}; db.all('Categorias').forEach(function(c){ mg[c.id]=c.margen; });
    db.all('Productos').forEach(function(p){ if(!p.id) return; var h=ult[p.id];
      if(vacio(p.precio)&&!vacio(p.costo)&&!vacio(mg[p.categoria])){ p.precio=conGanancia(p.costo,mg[p.categoria]); db.upsert('Productos',p); }
      if(!h||String(h.precio)!==String(p.precio)||String(h.costo)!==String(p.costo)) precioNuevo(p,h,p.por||'Hoja','Hoja o chat'); });
  }
  function datos(){
    cuadrarHistorial(); if(String(ses.ultima).slice(0,13)!==sello.slice(0,13)){ ses.ultima=sello; db.upsert('Sesiones',ses); } var g=puede('ganancias');
    function sin(o,ks){ if(g) return o; var c={}; for(var k in o) if(ks.indexOf(k)<0) c[k]=o[k]; return c; }
    return {version:VERSION,yo:{id:yo.id,nombre:yo.nombre,rol:yo.rol,correo:yo.correo||'',perfil:perfilDe(yo),foto:yo.foto||'',
      sesiones:db.all('Sesiones').filter(function(s){return s.usuario===yo.id&&s.activa==='si';}).map(function(s){return {id:s.id,dispositivo:s.dispositivo,creada:s.creada,ultima:s.ultima,esta:s.id===ses.id};}),permisos:PERMISOS.filter(puede)},
      categorias:db.all('Categorias').filter(function(c){return c.id&&c.activo!=='no';}).map(function(c){return sin(c,['margen']);}),
      productos:db.all('Productos').filter(function(p){return p.id;}).map(function(p){return sin(p,['costo','proveedor']);}),
      historial:db.all('Historial_Precios').map(function(h){return sin(h,['costo','costo_antes']);}),
      clientes:db.all('Clientes').filter(function(c){return c.id;}),
      cotizaciones:db.all('Cotizaciones').filter(function(c){return c.id&&c.estado!=='eliminada';}).map(function(c){ var o=sin(c,['costo_total']), k={}; for(var a in o) k[a]=o[a];
        k.lineas=JSON.parse(c.lineas||'[]').map(function(l){return sin(l,['costo']);}); return k; }),
      bitacora:puede('historial')?db.all('Bitacora').slice(-400):[],
      personas:db.all('Usuarios').map(function(u){ var p=perfilDe(u); return {id:u.id,nombre:u.nombre,cargo:p.cargo||'',frase:p.frase||'',avatar:p.avatar||'',color:p.color||'',foto:u.foto||''}; }),
      usuarios:!admin?[]:db.all('Usuarios').map(function(u){return {id:u.id,nombre:u.nombre,rol:u.rol,permisos:String(u.permisos||'').split(','),activo:u.activo,tieneCorreo:!!u.correo,whatsapp:perfilDe(u).whatsapp||''};})};
  }

  switch(req.accion){
  case 'datos': return datos();

  case 'producto': {
    exigir('productos'); var p=req.producto, old=p.id&&uno('Productos',p.id);
    if(p.id&&!old) throw new Error('Ese producto ya no existe.');
    if(!txt(p.nombre)) throw new Error('Falta el nombre del producto.');
    if(!uno('Categorias',p.categoria)) throw new Error('Escoja una categoría.');
    var n={id:old?old.id:'P'+env.id(),categoria:p.categoria,nombre:txt(p.nombre,140),marca:txt(p.marca,40),modelo:txt(p.modelo,60),tipo:txt(p.tipo,40),resolucion:txt(p.resolucion,20),tecnologia:txt(p.tecnologia,40),ir:txt(p.ir,20),unidad:txt(p.unidad,20)||'Unidad',
      costo:puede('ganancias')?num(p.costo):(old?old.costo:''),precio:num(p.precio),proveedor:puede('ganancias')?txt(p.proveedor,60):(old?old.proveedor:''),nota:txt(p.nota,300),activo:p.activo==='no'?'no':'si',actualizado:sello,por:yo.nombre};
    if(old) var antes={costo:old.costo,precio:old.precio};
    db.upsert('Productos',n);
    if(!old||String(antes.precio)!==String(n.precio)||String(antes.costo)!==String(n.costo)) precioNuevo(n,antes,yo.nombre,'App');
    bit(yo.nombre,old?(n.activo==='no'&&old.activo!=='no'?'Ocultó un producto':'Editó un producto'):'Agregó un producto',n.nombre+(old&&String(antes.precio)!==String(n.precio)?': L '+(vacio(antes.precio)?'sin precio':antes.precio)+' a L '+(vacio(n.precio)?'sin precio':n.precio):''));
    return {id:n.id,datos:datos()};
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
    exigir('cotizar'); var q=req.cotizacion, v=q.id&&uno('Cotizaciones',q.id);
    if(q.id&&(!v||v.estado==='eliminada')) throw new Error('Esa cotización ya no existe.');
    if(v&&q.actualizado!==v.actualizado){ var ex=new Error('El otro usuario cambió esta cotización hace un momento. Vuelva a abrirla.'); ex.codigo='conflicto'; throw ex; }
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
    var cl=(q.cliente_id&&uno('Clientes',q.cliente_id))||db.all('Clientes').filter(function(c){return c.nombre.toLowerCase()===nombre.toLowerCase()&&(!tel||!c.telefono||String(c.telefono).replace(/\D/g,'')===tel.replace(/\D/g,''));})[0];
    var cn={id:cl?cl.id:'K'+env.id(),nombre:nombre,telefono:tel,direccion:txt(q.direccion,200),contacto:txt(q.contacto,100),actualizado:sello,por:yo.nombre};
    db.upsert('Clientes',cn);
    var t=totales(ls,q.con_isv!=='no'), usados={}; db.all('Cotizaciones').forEach(function(c){usados[c.numero]=1;});
    var fecha=v?v.fecha:fechaHN(ahora), vence=v?v.vence:fechaHN(new Date(ahora.getTime()+VIGENCIA_DIAS*86400000));
    /* sello único para detectar cambios cruzados */
    var o={id:v?v.id:'Q'+env.id(),numero:v?v.numero:correlativo(ahora,usados),fecha:fecha,vence:vence,cliente_id:cn.id,cliente:nombre,telefono:tel,direccion:cn.direccion,contacto:cn.contacto,estado:v?v.estado:'pendiente',con_isv:q.con_isv==='no'?'no':'si',subtotal:t.subtotal,impuesto:t.impuesto,total:t.total,costo_total:t.costo,vendedor:v?v.vendedor:yo.nombre,lineas:JSON.stringify(ls),unitario:q.unitario==='no'?'no':'si',creado:v?v.creado:sello,actualizado:sello+'#'+env.id().slice(0,4),por:yo.nombre};
    if(o.lineas.length>45000) throw new Error('La cotización tiene demasiadas líneas.');
    db.upsert('Cotizaciones',o); bit(yo.nombre,v?'Editó una cotización':'Creó una cotización',o.numero+' · '+nombre+' · L '+o.total.toFixed(2));
    return {id:o.id,datos:datos()};
  }
  case 'estado': {
    exigir('estados'); var w=uno('Cotizaciones',req.id); if(!w) throw new Error('Esa cotización ya no existe.');
    if(['pendiente','aprobada','perdida'].indexOf(req.estado)<0) throw new Error('Estado no válido.');
    w.estado=req.estado; w.actualizado=sello+'#'+env.id().slice(0,4); db.upsert('Cotizaciones',w); bit(yo.nombre,'Marcó como '+req.estado,w.numero+' · '+w.cliente); return {datos:datos()};
  }
  case 'eliminar': {
    exigir('eliminar'); var z=uno('Cotizaciones',req.id); if(!z) throw new Error('Esa cotización ya no existe.');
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
    function de(v,ops){ return ops.indexOf(v)>=0?v:''; }
    yo.perfil=JSON.stringify({cargo:txt(pf.cargo,40),whatsapp:txt(pf.whatsapp,20),frase:txt(pf.frase,100),avatar:de(pf.avatar,['camara','escudo','rayo','llave','red','estrella']),color:de(pf.color,['amarillo','verde','celeste','rosado','lila']),tema:de(pf.tema,['claro','oscuro']),inicio:de(pf.inicio,['clientes','nueva','productos'])});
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
    upsert:function(t,o){ var m=cargar(t); for(var i=0;i<m.filas.length;i++) if(m.filas[i].o.id===o.id){ m.filas[i].o=o; escribir(t,m,m.filas[i].fila,o); return; } this.append(t,o); }
  };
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
