import { useCallback, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { LeafIcon } from '../components/Logo.jsx';
import { IconCode, IconDownload, IconPlay, IconTerminal, IconTrash, IconUpload } from '../components/Icons.jsx';
import { greencode, greencodeTheme } from '../editor/greencode.js';
import { ejecutarPrograma } from '../editor/api.js';
import { lineasDeResultado } from '../editor/consola.js';
import { marcarErrores, marcasDeError } from '../editor/errores.js';
import { descargarGrc, leerArchivoGrc, nombreGrc } from '../editor/archivos.js';
import ejemploInicial from '../demos/inicial.grc?raw';
import '../styles/editor.css';

/**
 * Página del Editor.
 *  - J1 (Jesús): estructura visual.
 *  - E2 (Emiliano): CodeMirror con resaltado de GreenCode, campo Entrada, Ejecutar contra POST /api/run, consola.
 *  - E3 (Emiliano): errores marcados en el código y en la consola, importar / exportar .grc, limpiar.
 */
const CONSOLA_INICIAL = [
  { tipo: 'muted', texto: 'GreenCode v1.0 listo.' },
  { tipo: 'info', texto: 'Presiona Ejecutar (o Ctrl+Enter) para correr el programa.' },
];

const ESTADOS = {
  lista: 'Lista',
  ejecutando: 'Ejecutando…',
  correcto: 'Correcto',
  errores: 'Con errores',
};

const normalizar = (texto) => texto.replace(/\r\n/g, '\n');
const NOMBRE_INICIAL = 'programa.grc';

// Fuera del componente a propósito: @uiw/react-codemirror reconfigura el editor cada vez que
// cambia la identidad de basicSetup, onUpdate o extensions, y esa reconfiguración borra las
// marcas de error. Todo lo que recibe <CodeMirror> debe ser estable entre renders.
const BASIC_SETUP = {
  foldGutter: false,
  autocompletion: false,
  searchKeymap: true,
  highlightActiveLine: true,
  highlightActiveLineGutter: true,
  tabSize: 2,
};

export default function Editor() {
  const location = useLocation();
  // Si se llega desde el tutorial ("Probar este ejemplo"), se usa ese código.
  const [codigo, setCodigo] = useState(() => normalizar(location.state?.code ?? ejemploInicial));
  // Último código cargado o descargado: si el actual es distinto, hay cambios sin exportar.
  const [base, setBase] = useState(codigo);
  const [nombre, setNombre] = useState(NOMBRE_INICIAL);
  // ...y su entrada para captar, si la lección la trae.
  const [entrada, setEntrada] = useState(() => normalizar(location.state?.input ?? ''));
  const [consola, setConsola] = useState(CONSOLA_INICIAL);
  const [resultado, setResultado] = useState(null);
  const [verTraza, setVerTraza] = useState(false);
  const verTrazaRef = useRef(false);
  const [estado, setEstado] = useState('lista');
  const [cursor, setCursor] = useState({ ln: 1, col: 1 });
  const cmRef = useRef(null);
  const archivoRef = useRef(null);

  const sinExportar = codigo !== base;

  const avisar = (texto, tipo = 'muted') => setConsola((c) => [...c, { tipo, texto }]);

  const pintar = (r, traza, archivo) => [
    { tipo: 'muted', texto: `› ${archivo}` },
    ...lineasDeResultado(r, traza),
  ];

  const ejecutar = useCallback(async () => {
    if (estado === 'ejecutando') return;
    setEstado('ejecutando');
    setConsola([{ tipo: 'muted', texto: `› Ejecutando ${nombre}…` }]);
    const codigoEjecutado = codigo;
    const r = await ejecutarPrograma(codigoEjecutado, entrada);
    setResultado(r);
    setConsola(pintar(r, verTrazaRef.current, nombre));
    setEstado(r.ok ? 'correcto' : 'errores');
    // Solo se marcan las líneas si el código no cambió mientras se ejecutaba.
    const view = cmRef.current?.view;
    if (view && view.state.doc.toString() === codigoEjecutado) marcarErrores(view, r.errors);
  }, [codigo, entrada, estado, nombre]);

  /** Lleva el cursor a la línea (y columna) de un error de la consola. */
  const irA = (linea, col) => {
    const view = cmRef.current?.view;
    if (!view || linea > view.state.doc.lines) return;
    const l = view.state.doc.line(linea);
    const pos = Math.min(l.from + (col ? col - 1 : 0), l.to);
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
    view.focus();
  };

  // Atajos: Ctrl+Enter ejecuta, Ctrl+S exporta, Ctrl+O importa. Las extensiones se crean una
  // sola vez y leen la versión más reciente de cada acción desde una referencia.
  const acciones = useRef({});
  const atajo = (key, accion) => ({
    key,
    preventDefault: true,
    run: () => {
      acciones.current[accion]?.();
      return true;
    },
  });
  const extensiones = useMemo(
    () => [
      ...greencode,
      ...marcasDeError,
      Prec.highest(keymap.of([atajo('Mod-Enter', 'ejecutar'), atajo('Mod-s', 'exportar'), atajo('Mod-o', 'importar')])),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const alternarTraza = () => {
    const siguiente = !verTraza;
    verTrazaRef.current = siguiente;
    setVerTraza(siguiente);
    if (resultado && estado !== 'ejecutando') setConsola(pintar(resultado, siguiente));
  };

  const limpiarConsola = () => {
    setResultado(null);
    setConsola(CONSOLA_INICIAL);
    setEstado('lista');
  };

  /** Pide confirmación antes de descartar código que no se ha exportado. */
  const confirmarDescarte = (accion) =>
    !sinExportar || window.confirm(`El código tiene cambios sin exportar. ¿${accion} de todos modos?`);

  /**
   * Reemplaza el contenido del editor por un programa nuevo (importado, ejemplo o vacío).
   * Se escribe directo en la vista: si se dependiera solo de la prop value, @uiw/react-codemirror
   * pospone el cambio mientras el usuario acaba de teclear y el editor mostraría otro texto.
   */
  const cargar = (texto, archivo) => {
    const view = cmRef.current?.view;
    if (view) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: texto } });
    setCodigo(texto);
    setBase(texto);
    setNombre(archivo);
    setResultado(null);
    setEstado('lista');
  };

  const importar = () => archivoRef.current?.click();

  const alElegirArchivo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file || !confirmarDescarte('Importar')) return;
    try {
      const { texto, aviso } = await leerArchivoGrc(file);
      cargar(texto, nombreGrc(file.name));
      const lineas = texto === '' ? 0 : texto.replace(/\n$/, '').split('\n').length;
      setConsola([{ tipo: 'ok', texto: `› Se importó ${file.name} (${lineas} líneas).` }]);
      if (aviso) avisar(aviso, 'error');
    } catch (err) {
      avisar(`› No se importó: ${err.message}`, 'error');
    }
  };

  const exportar = () => {
    if (codigo.trim() === '') {
      avisar('› No hay código para exportar.', 'error');
      return;
    }
    const final = descargarGrc(nombre, codigo);
    setBase(codigo);
    avisar(`› Se descargó ${final}.`, 'ok');
  };

  const limpiar = () => {
    if (!confirmarDescarte('Limpiar el editor')) return;
    cargar('', NOMBRE_INICIAL);
    setEntrada('');
    setConsola([{ tipo: 'muted', texto: '› Editor y consola limpios.' }]);
  };

  const restaurar = () => {
    if (!confirmarDescarte('Restaurar el ejemplo')) return;
    cargar(normalizar(ejemploInicial), NOMBRE_INICIAL);
    setEntrada('');
    limpiarConsola();
  };

  acciones.current = { ejecutar, exportar, importar };

  const actualizarCursor = useCallback((vu) => {
    if (!vu.docChanged && !vu.selectionSet) return;
    const pos = vu.state.selection.main.head;
    const linea = vu.state.doc.lineAt(pos);
    setCursor({ ln: linea.number, col: pos - linea.from + 1 });
  }, []);

  const ejecutando = estado === 'ejecutando';

  return (
    <section className="lab">
      <div className="container">
        <header className="section-head">
          <div>
            <span className="eyebrow">Laboratorio GreenCode</span>
            <h1 className="section-title">
              Escribe. Ejecuta.
              <br />
              Haz crecer tus ideas.
            </h1>
          </div>
          <p className="section-lead">
            Un espacio completo para experimentar con el lenguaje, importar tus archivos y detectar errores antes
            de llevar la lógica al invernadero.
          </p>
        </header>
      </div>

      <div className="container container--wide">
        <div className="workspace">
          {/* Barra superior */}
          <div className="ws-top">
            <div className="ws-tab">
              <LeafIcon size={16} />
              <span>{nombre}</span>
              <i
                className={`ws-tab-dot ${sinExportar ? 'ws-tab-dot--cambios' : ''}`}
                title={sinExportar ? 'Cambios sin exportar' : 'Sin cambios'}
                aria-label={sinExportar ? 'Cambios sin exportar' : undefined}
              />
            </div>
            <div className="ws-actions">
              <input
                ref={archivoRef}
                type="file"
                accept=".grc"
                onChange={alElegirArchivo}
                hidden
                aria-hidden="true"
              />
              <button type="button" className="ws-btn" onClick={importar} title="Importar .grc (Ctrl+O)">
                <IconUpload width={15} height={15} /> <span>Importar</span>
              </button>
              <button type="button" className="ws-btn" onClick={exportar} title="Exportar .grc (Ctrl+S)">
                <IconDownload width={15} height={15} /> <span>Exportar</span>
              </button>
              <button type="button" className="ws-btn" onClick={limpiar} title="Limpiar editor y consola">
                <IconTrash width={15} height={15} /> <span>Limpiar</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm ws-run"
                onClick={ejecutar}
                disabled={ejecutando}
                title="Ejecutar (Ctrl+Enter)"
              >
                <IconPlay width={15} height={15} /> {ejecutando ? 'Ejecutando…' : 'Ejecutar'}
              </button>
            </div>
          </div>

          <div className="ws-panes">
            {/* Panel del editor */}
            <div className="ws-pane ws-editor">
              <div className="ws-pane-head">
                <span><IconCode width={13} height={13} /> Editor</span>
              </div>
              <div className="ws-code">
                <CodeMirror
                  ref={cmRef}
                  className="ws-cm"
                  value={codigo}
                  onChange={setCodigo}
                  onUpdate={actualizarCursor}
                  theme={greencodeTheme}
                  extensions={extensiones}
                  height="100%"
                  basicSetup={BASIC_SETUP}
                  aria-label="Código GreenCode"
                />
              </div>
            </div>

            {/* Panel de la consola */}
            <div className="ws-pane ws-console">
              <div className="ws-pane-head">
                <span><IconTerminal width={13} height={13} /> Consola</span>
                <span className="ws-head-right">
                  <b className={`ws-estado ws-estado--${estado}`}>{ESTADOS[estado]}</b>
                  <button type="button" onClick={alternarTraza} aria-pressed={verTraza}>
                    {verTraza ? 'Ocultar traza' : 'Ver traza'}
                  </button>
                  <button type="button" onClick={limpiarConsola}>Limpiar consola</button>
                </span>
              </div>

              <label className="ws-input">
                <span className="ws-input-label">
                  Entrada <small>valores para captar, uno por línea</small>
                </span>
                <textarea
                  value={entrada}
                  onChange={(e) => setEntrada(e.target.value)}
                  rows={3}
                  spellCheck={false}
                  placeholder={'31.5\nencendido'}
                />
              </label>

              <div className="ws-output" role="log" aria-live="polite" aria-busy={ejecutando}>
                {consola.map((l, i) =>
                  l.linea ? (
                    <button
                      key={i}
                      type="button"
                      className={`out out--${l.tipo} out--link`}
                      onClick={() => irA(l.linea, l.col)}
                      title={`Ir a la línea ${l.linea}`}
                    >
                      {l.texto}
                    </button>
                  ) : (
                    <p key={i} className={`out out--${l.tipo}`}>{l.texto}</p>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="ws-status">
            <span><i className="status-dot" /> GreenCode 1.0 · Ctrl+Enter ejecutar · Ctrl+S exportar · Ctrl+O importar</span>
            <span>UTF-8 · Ln {cursor.ln}, Col {cursor.col}</span>
          </div>
        </div>

        <p className="lab-hint">
          Prueba rápida:{' '}
          <button type="button" onClick={restaurar}>Restaurar ejemplo inicial</button> · Extensión de archivo{' '}
          <code>.grc</code>
        </p>
      </div>
    </section>
  );
}
