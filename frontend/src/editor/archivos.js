/**
 * Importar y exportar programas .grc (todo en el navegador; el backend no participa).
 */
export const EXTENSION = '.grc';
export const MAX_BYTES = 256 * 1024;

/** Nombre de archivo seguro para descargar, siempre con extensión .grc. */
export function nombreGrc(nombre) {
  const base = (nombre || 'programa').trim().replace(/[\\/:*?"<>|]+/g, '_') || 'programa';
  return base.toLowerCase().endsWith(EXTENSION) ? base : base + EXTENSION;
}

/**
 * Lee un archivo elegido por el usuario. Lanza Error con un mensaje para la consola si no es
 * un .grc de texto. Devuelve { texto, aviso } donde aviso es null o una advertencia no bloqueante.
 */
export async function leerArchivoGrc(file) {
  if (!file.name.toLowerCase().endsWith(EXTENSION)) {
    throw new Error(`"${file.name}" no es un archivo .grc. Solo se pueden importar programas GreenCode.`);
  }
  if (file.size > MAX_BYTES) {
    throw new Error(`"${file.name}" pesa ${Math.round(file.size / 1024)} KB; el máximo es ${MAX_BYTES / 1024} KB.`);
  }
  const crudo = await file.text();
  if (crudo.includes('\u0000')) {
    throw new Error(`"${file.name}" no parece un archivo de texto.`);
  }
  const texto = crudo.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const aviso = texto.includes('�')
    ? `"${file.name}" no está guardado en UTF-8: revisa acentos y la letra ñ.`
    : null;
  return { texto, aviso };
}

/** Descarga el código como archivo .grc. Devuelve el nombre usado. */
export function descargarGrc(nombre, codigo) {
  const final = nombreGrc(nombre);
  const url = URL.createObjectURL(new Blob([codigo], { type: 'text/plain;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = final;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return final;
}
