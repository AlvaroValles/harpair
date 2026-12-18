import { InputError } from './core.js';

// Only these application messages may reach a user. Parser, filesystem and
// runtime errors can contain private paths or fragments of the source file.
const inputMessages = new Map([
  ['Expected JSON text.', 'Se esperaba texto JSON.'],
  ['File exceeds the 20 MiB limit.', 'El archivo supera el límite de 20 MiB.'],
  ['Invalid JSON. Check the file format and encoding.', 'JSON no válido. Revisa el formato y la codificación del archivo.'],
  ['Expected a HAR file with a non-empty log.entries array.', 'Se esperaba un HAR con al menos una entrada en log.entries.'],
  ['Capture exceeds the 10,000 request limit.', 'La captura supera el límite de 10.000 entradas.'],
  ['Capture has no HTTP or HTTPS requests.', 'La captura no contiene peticiones HTTP ni HTTPS.'],
  ['Expected two parsed captures and a boolean matching mode.', 'Se esperaban dos capturas válidas y un modo de comparación.'],
  ['Expected a Harpair v1 or v2 report.', 'Se esperaba un informe de Harpair v1 o v2.'],
  ['Invalid report request list.', 'La lista de peticiones del informe no es válida.'],
  ['Invalid report request fields.', 'Los campos de una petición del informe no son válidos.'],
  ['Inconsistent route identity in report.', 'Hay una ruta con datos contradictorios en el informe.'],
  ['Unexpected report encoding. Use an unedited Harpair JSON export.', 'Formato inesperado. Usa el archivo JSON original exportado por Harpair.'],
  ['Expected a regular file.', 'Se requiere un archivo normal.'],
  ['File exceeds the size limit.', 'El archivo supera el límite de tamaño.'],
  ['File changed while reading. Try again.', 'El archivo ha cambiado durante la lectura. Vuelve a intentarlo.'],
  ['Expected UTF-8 text.', 'Se esperaba texto en UTF-8.'],
]);

export function errorMessage(error, lang = 'en') {
  const es = lang === 'es';
  if (error instanceof InputError) {
    const message = error.message;
    if (inputMessages.has(message)) return es ? inputMessages.get(message) : message;
    const entry = /^Entry ([1-9]\d{0,4}) needs (an absolute HTTP or HTTPS URL|an HTTP method)\.$/.exec(message);
    if (entry && Number(entry[1]) <= 10000) {
      if (!es) return message;
      return `La entrada ${entry[1]} necesita ` +
        (entry[2] === 'an HTTP method' ? 'un método HTTP.' : 'una URL absoluta HTTP o HTTPS.');
    }
  }
  return es ? 'No se pudo abrir el archivo.' : 'Could not open file.';
}
