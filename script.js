"use strict";

const BASE = "https://dog.ceo/api";

/* ---------- Referencias al HTML ---------- */
const selector = document.getElementById("selector-raza");
const contador = document.getElementById("contador");
const zonaCarga = document.getElementById("zona-carga");
const zonaError = document.getElementById("zona-error");
const galeria = document.getElementById("galeria");
const botonMas = document.getElementById("btn-mas");

/* ---------- Estado (equivale a los useState) ---------- */
let imagenes = []; // direcciones que se ven en la galería
let razaElegida = ""; // "" = todas las razas
let cargando = false;
let controladorPrincipal = null; // petición de las 50 imágenes
let controladorMas = null; // petición del botón "Traer 5"

/* ---------- Peticiones con fetch ---------- */
function pedir(ruta, signal) {
  return fetch(BASE + ruta, { signal: signal })
    .then(function (respuesta) {
      if (!respuesta.ok) {
        throw new Error("La API respondió con el código " + respuesta.status);
      }
      return respuesta.json();
    })
    .then(function (datos) {
      if (datos.status !== "success") {
        throw new Error("La API no devolvió una respuesta válida");
      }
      return datos.message;
    });
}

// message es un objeto: lo convertimos en lista ordenada de nombres
function pedirRazas(signal) {
  return pedir("/breeds/list/all", signal).then(function (objeto) {
    return Object.keys(objeto).sort(function (a, b) {
      return a.localeCompare(b);
    });
  });
}

// raza vacía = todas las razas
function pedirImagenes(raza, cantidad, signal) {
  const ruta = raza
    ? "/breed/" + raza + "/images/random/" + cantidad
    : "/breeds/image/random/" + cantidad;
  return pedir(ruta, signal);
}

/* ---------- Utilidades ---------- */
function capitalizar(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// ".../breeds/hound-afghan/foto.jpg" -> "hound afghan"
function razaDesdeUrl(url) {
  const resto = url.split("breeds/")[1] || "";
  const raza = resto.split("/")[0] || "desconocida";
  return raza.replace(/-/g, " ");
}

function mensajeDeError(e) {
  return e instanceof TypeError
    ? "No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo."
    : e.message;
}

/* ---------- Dibujar en pantalla ---------- */
function crearTarjeta(url) {
  const raza = razaDesdeUrl(url);

  const figura = document.createElement("figure");
  figura.className = "tarjeta";

  const img = document.createElement("img");
  img.src = url;
  img.alt = "Perro de raza " + raza;
  img.loading = "lazy"; // carga diferida

  const pie = document.createElement("figcaption");
  pie.textContent = raza;

  figura.appendChild(img);
  figura.appendChild(pie);
  return figura;
}

function agregarTarjetas(urls) {
  urls.forEach(function (url) {
    galeria.appendChild(crearTarjeta(url));
  });
}

function vaciarGaleria() {
  galeria.innerHTML = "";
}

function actualizarContador() {
  const nombre = razaElegida ? capitalizar(razaElegida) : "Todas";
  contador.textContent = imagenes.length + " imágenes · raza: " + nombre;
}

function setCargando(valor) {
  cargando = valor;
  botonMas.disabled = valor;
  zonaCarga.innerHTML = "";
  if (valor) {
    const caja = document.createElement("div");
    caja.className = "mensaje";
    caja.setAttribute("role", "status");
    const texto = document.createElement("p");
    texto.textContent = "Cargando imágenes…";
    caja.appendChild(texto);
    zonaCarga.appendChild(caja);
  }
}

function limpiarError() {
  zonaError.innerHTML = "";
}

function mostrarError(texto, alReintentar) {
  zonaError.innerHTML = "";

  const caja = document.createElement("div");
  caja.className = "mensaje mensaje-error";
  caja.setAttribute("role", "alert");

  const parrafo = document.createElement("p");
  parrafo.textContent = texto;

  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "boton";
  boton.textContent = "Reintentar";
  boton.addEventListener("click", alReintentar);

  caja.appendChild(parrafo);
  caja.appendChild(boton);
  zonaError.appendChild(caja);
}

/* ---------- Lógica principal ---------- */

// Lista de razas para el selector (una sola vez)
function cargarRazas() {
  pedirRazas()
    .then(function (razas) {
      razas.forEach(function (raza) {
        const opcion = document.createElement("option");
        opcion.value = raza;
        opcion.textContent = capitalizar(raza);
        selector.appendChild(opcion);
      });
    })
    .catch(function (e) {
      mostrarError(mensajeDeError(e), function () {
        limpiarError();
        cargarRazas();
      });
    });
}

// 50 imágenes: al abrir, al cambiar de raza y al reintentar
function cargarImagenes() {
  // Cancela lo que estuviera pendiente para evitar respuestas desordenadas
  if (controladorPrincipal) controladorPrincipal.abort();
  if (controladorMas) controladorMas.abort();

  const controlador = new AbortController();
  controladorPrincipal = controlador;

  setCargando(true);
  limpiarError();

  pedirImagenes(razaElegida, 50, controlador.signal)
    .then(function (lista) {
      imagenes = lista; // reemplaza, no mezcla
      vaciarGaleria();
      agregarTarjetas(imagenes);
      actualizarContador();
    })
    .catch(function (e) {
      if (e.name === "AbortError") return;
      imagenes = [];
      vaciarGaleria();
      actualizarContador();
      mostrarError(mensajeDeError(e), cargarImagenes);
    })
    .finally(function () {
      // Una petición cancelada no debe apagar la carga de la nueva
      if (!controlador.signal.aborted) setCargando(false);
    });
}

// Agrega 5 al final, sin borrar y sin repetir.
// Se piden 10 para que, al descartar repetidas, casi siempre queden 5.
function traerCinco() {
  const controlador = new AbortController();
  controladorMas = controlador;

  setCargando(true);
  limpiarError();

  pedirImagenes(razaElegida, 10, controlador.signal)
    .then(function (candidatas) {
      const existentes = new Set(imagenes);
      const nuevas = [];
      for (let i = 0; i < candidatas.length && nuevas.length < 5; i++) {
        if (!existentes.has(candidatas[i])) {
          existentes.add(candidatas[i]);
          nuevas.push(candidatas[i]);
        }
      }
      imagenes = imagenes.concat(nuevas);
      agregarTarjetas(nuevas);
      actualizarContador();
    })
    .catch(function (e) {
      if (e.name === "AbortError") return;
      // Las fotos anteriores se conservan
      mostrarError(mensajeDeError(e), traerCinco);
    })
    .finally(function () {
      if (!controlador.signal.aborted) setCargando(false);
    });
}

/* ---------- Eventos ---------- */
selector.addEventListener("change", function () {
  razaElegida = selector.value;
  cargarImagenes();
});

botonMas.addEventListener("click", traerCinco);

/* ---------- Inicio ---------- */
cargarRazas();
cargarImagenes();
