// Radio Online: las emisoras que subes desde TotalPlayer o My_Player, para escuchar en cualquier navegador.
// Solo lee: la lista se cambia desde las aplicaciones ("Subir mi lista").
"use strict";

// Proyecto de Supabase. La clave "publishable" está hecha para ir a la vista en una web:
// solo permite leer las emisoras (lo demás lo protegen las normas de la base de datos).
const SUPABASE_URL = "https://felyashiecwykrgnwqac.supabase.co";
const SUPABASE_KEY = "sb_publishable_WVUcWaQwn6tYXCTmbF6Fpg_FQOTC_BD";

const $ = (id) => document.getElementById(id);
const audio = $("audio");
const lista = $("emisoras");

let emisoras = [];
let actual = null;     // la emisora elegida
let quiereSonar = false;
let hls = null;        // reproductor HLS (solo para .m3u8 en navegadores que no lo leen solos)
let reintentos = 0;

// ---------- Guardar pequeñas cosas en este navegador (la última emisora y el volumen) ----------

function leer(clave, porDefecto) {
    try {
        const valor = localStorage.getItem("radio_" + clave);
        return valor === null ? porDefecto : JSON.parse(valor);
    } catch (e) {
        return porDefecto;
    }
}

function guardar(clave, valor) {
    try { localStorage.setItem("radio_" + clave, JSON.stringify(valor)); } catch (e) { /* sin memoria: da igual */ }
}

// ---------- Cargar la lista ----------

async function cargar() {
    try {
        const respuesta = await fetch(
            SUPABASE_URL + "/rest/v1/radio_emisoras?select=id,nombre,url,logo,orden,actualizado&order=orden.asc",
            { headers: { apikey: SUPABASE_KEY } });
        if (!respuesta.ok) throw new Error("HTTP " + respuesta.status);
        emisoras = await respuesta.json();
    } catch (e) {
        $("resumen").textContent = "No se ha podido cargar la lista de emisoras.";
        mostrarAviso("No hay conexión con el servidor. Prueba a recargar la página en un momento.");
        return;
    }

    if (emisoras.length === 0) {
        $("resumen").textContent = "Todavía no hay emisoras.";
        mostrarAviso("Sube tu lista desde TotalPlayer o My_Player (Radio › Subir mi lista).");
        return;
    }

    const fechas = emisoras.map(e => Date.parse(e.actualizado)).filter(n => !isNaN(n));
    const ultima = fechas.length ? new Date(Math.max(...fechas)) : null;
    $("resumen").textContent = emisoras.length + (emisoras.length === 1 ? " emisora" : " emisoras")
        + (ultima ? " · lista subida el " + ultima.toLocaleDateString("es-ES") + " a las "
            + ultima.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "");

    pintarLista();
    const ultimaId = leer("ultima", null);
    elegir(emisoras.find(e => e.id === ultimaId) || emisoras[0], false);
    $("barra").hidden = false;
}

function mostrarAviso(texto) {
    const aviso = $("aviso");
    aviso.textContent = texto;
    aviso.hidden = false;
}

function rutaLogo(logo) {
    if (!logo) return null;
    if (logo.startsWith("res:")) return "logos/" + logo.substring(4) + ".png"; // los 4 logos de serie
    if (logo.startsWith("https://") || logo.startsWith("http://")) return logo;
    return null;
}

function inicial(nombre) {
    return (nombre || "?").trim().charAt(0).toUpperCase() || "?";
}

function soloHttp(url) {
    return location.protocol === "https:" && /^http:\/\//i.test(url || "");
}

function pintarLista() {
    lista.innerHTML = "";
    for (const emisora of emisoras) {
        const li = document.createElement("li");
        const boton = document.createElement("button");
        boton.className = "emisora";
        boton.title = emisora.nombre;
        boton.dataset.id = emisora.id;

        const logo = document.createElement("div");
        logo.className = "logo";
        const letra = document.createElement("span");
        letra.textContent = inicial(emisora.nombre);
        logo.appendChild(letra);
        const ruta = rutaLogo(emisora.logo);
        if (ruta) {
            const img = document.createElement("img");
            img.alt = "";
            img.loading = "lazy";
            img.src = ruta;
            img.onload = () => { letra.hidden = true; };
            img.onerror = () => { img.remove(); };
            logo.appendChild(img);
        }
        if (soloHttp(emisora.url)) {
            const marca = document.createElement("span");
            marca.className = "marca-http";
            marca.textContent = "http";
            marca.title = "Esta emisora no emite con conexión segura: puede que el navegador no la deje sonar";
            logo.appendChild(marca);
        }

        const nombre = document.createElement("span");
        nombre.className = "nombre";
        nombre.textContent = emisora.nombre;

        boton.append(logo, nombre);
        boton.addEventListener("click", () => {
            // Tocar la que ya suena no la reinicia
            if (emisora === actual && quiereSonar) return;
            elegir(emisora, true);
        });
        li.appendChild(boton);
        lista.appendChild(li);
    }
}

// ---------- Escuchar ----------

function elegir(emisora, sonar) {
    if (!emisora) return;
    parar(false);
    actual = emisora;
    guardar("ultima", emisora.id);
    for (const boton of lista.querySelectorAll(".emisora"))
        boton.classList.toggle("actual", boton.dataset.id === emisora.id);

    $("barraNombre").textContent = emisora.nombre;
    $("barraInicial").textContent = inicial(emisora.nombre);
    const logo = $("barraLogo");
    const ruta = rutaLogo(emisora.logo);
    if (ruta) { logo.src = ruta; logo.hidden = false; } else { logo.removeAttribute("src"); logo.hidden = true; }
    estado("Parada");
    actualizarSesion();
    if (sonar) escuchar();
}

function escuchar() {
    if (!actual) return;
    quiereSonar = true;
    reintentos = 0;
    conectar();
    pintarBoton();
}

function conectar() {
    const url = actual.url;
    estado("Conectando…");
    quitarHls();
    const esHls = /\.m3u8(\?|$)/i.test(url);
    if (esHls && !audio.canPlayType("application/vnd.apple.mpegurl") && window.Hls && window.Hls.isSupported()) {
        hls = new window.Hls();
        hls.on(window.Hls.Events.ERROR, (evento, datos) => { if (datos.fatal) fallo(); });
        hls.loadSource(url);
        hls.attachMedia(audio);
    } else {
        audio.src = url;
    }
    const promesa = audio.play();
    if (promesa && promesa.catch) promesa.catch(() => { if (quiereSonar) fallo(); });
}

function parar(pintar = true) {
    quiereSonar = false;
    audio.pause();
    quitarHls();
    audio.removeAttribute("src");
    audio.load();
    if (pintar) {
        estado("Parada");
        pintarBoton();
    }
}

function quitarHls() {
    if (hls) { hls.destroy(); hls = null; }
}

function fallo() {
    if (!quiereSonar) return;
    // Si se corta, se vuelve a intentar hasta 3 veces, como en TotalPlayer
    if (reintentos < 3) {
        reintentos++;
        estado("Se ha cortado. Volviendo a conectar…");
        setTimeout(() => { if (quiereSonar) conectar(); }, 3000);
        return;
    }
    quiereSonar = false;
    pintarBoton();
    estado(soloHttp(actual.url)
        ? "Esta emisora no emite con conexión segura (https): escúchala en TotalPlayer o en el móvil"
        : "No se ha podido conectar con la emisora", "error");
}

function relativa(paso) {
    if (!emisoras.length) return;
    const i = Math.max(0, emisoras.indexOf(actual));
    elegir(emisoras[(i + paso + emisoras.length) % emisoras.length], true);
}

audio.addEventListener("playing", () => { reintentos = 0; estado("En directo", "sonando"); });
audio.addEventListener("waiting", () => { if (quiereSonar) estado("Conectando…"); });
audio.addEventListener("error", () => { if (quiereSonar && !hls) fallo(); });
audio.addEventListener("ended", () => { if (quiereSonar) fallo(); }); // en una radio, "fin" = se ha cortado

function estado(texto, clase) {
    const e = $("barraEstado");
    e.textContent = texto;
    e.className = "suave" + (clase ? " " + clase : "");
}

// Los iconos son SVG, y en SVG la propiedad .hidden no existe: hay que poner o quitar el atributo
function ver(elemento, visible) {
    elemento.toggleAttribute("hidden", !visible);
}

function pintarBoton() {
    ver($("iconoPlay"), !quiereSonar);
    ver($("iconoStop"), quiereSonar);
    $("play").title = quiereSonar ? "Parar" : "Escuchar";
    $("play").setAttribute("aria-label", $("play").title);
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = quiereSonar ? "playing" : "paused";
}

// ---------- Botones y teclado ----------

$("play").addEventListener("click", () => quiereSonar ? parar() : escuchar());
$("anterior").addEventListener("click", () => relativa(-1));
$("siguiente").addEventListener("click", () => relativa(+1));

const volumen = $("volumen");
volumen.value = leer("volumen", 80);
audio.volume = volumen.value / 100;
volumen.addEventListener("input", () => {
    audio.volume = volumen.value / 100;
    guardar("volumen", Number(volumen.value));
    if (audio.muted) silenciar(false);
});

function silenciar(mudo) {
    audio.muted = mudo;
    ver($("iconoVol"), !mudo);
    ver($("iconoMudo"), mudo);
    $("silencio").classList.toggle("activo", mudo);
    $("silencio").title = mudo ? "Quitar el silencio" : "Silenciar";
}
$("silencio").addEventListener("click", () => silenciar(!audio.muted));

document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key === " ") { e.preventDefault(); quiereSonar ? parar() : escuchar(); }
    else if (e.key === "ArrowRight") relativa(+1);
    else if (e.key === "ArrowLeft") relativa(-1);
    else if (e.key === "m" || e.key === "M") silenciar(!audio.muted);
});

// Controles del móvil y de la pantalla de bloqueo
function actualizarSesion() {
    if (!("mediaSession" in navigator) || !actual) return;
    const ruta = rutaLogo(actual.logo);
    navigator.mediaSession.metadata = new MediaMetadata({
        title: actual.nombre,
        artist: "Radio Online",
        artwork: ruta ? [{ src: new URL(ruta, location.href).href, sizes: "256x256" }] : [],
    });
}

if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => escuchar());
    navigator.mediaSession.setActionHandler("pause", () => parar());
    navigator.mediaSession.setActionHandler("stop", () => parar());
    navigator.mediaSession.setActionHandler("previoustrack", () => relativa(-1));
    navigator.mediaSession.setActionHandler("nexttrack", () => relativa(+1));
}

cargar();
