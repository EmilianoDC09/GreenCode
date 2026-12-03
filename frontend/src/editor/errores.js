import { diagnosticCount, lintGutter, setDiagnostics } from '@codemirror/lint';
import { EditorState } from '@codemirror/state';
import { ETIQUETAS } from './consola.js';

/**
 * Marca en el editor las líneas con error que devolvió /api/run (subrayado, marcador en el
 * margen y el mensaje al pasar el cursor). Las marcas se borran en cuanto se edita el código,
 * para que nunca señalen una línea que ya cambió.
 */
function aDiagnosticos(doc, errores) {
  return errores
    .filter((e) => Number.isInteger(e.line) && e.line >= 1 && e.line <= doc.lines)
    .map((e) => {
      const linea = doc.line(e.line);
      let from = linea.from;
      let to = linea.to;
      if (Number.isInteger(e.col)) {
        from = Math.min(Math.max(linea.from + e.col - 1, linea.from), linea.to);
        to = Math.min(from + 1, linea.to);
        if (from === to) from = linea.from; // error al final de la línea
      }
      return { from, to, severity: 'error', message: `${ETIQUETAS[e.type] ?? 'Error'}: ${e.message}` };
    });
}

export function marcarErrores(view, errores) {
  view.dispatch(setDiagnostics(view.state, aDiagnosticos(view.state.doc, errores)));
}

const limpiarAlEditar = EditorState.transactionExtender.of((tr) =>
  tr.docChanged && diagnosticCount(tr.startState) > 0 ? setDiagnostics(tr.startState, []) : null
);

export const marcasDeError = [lintGutter(), limpiarAlEditar];
