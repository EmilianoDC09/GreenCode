package com.greencode.runner;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Traduce al español los mensajes de error que genera ANTLR (en inglés) para el lexer y el parser
 * de GreenCode. Es solo presentación: no cambia qué se considera error ni dónde se detecta.
 *
 * Formatos de ANTLR 4.9 que se reconocen (DefaultErrorStrategy y Lexer):
 *   token recognition error at: 'X'
 *   missing A at B
 *   mismatched input A expecting B
 *   extraneous input A expecting B
 *   no viable alternative at input A
 * Cualquier otro mensaje se devuelve sin cambios.
 */
public final class MensajesAntlr {

    private static final Pattern RECONOCIMIENTO = Pattern.compile("^token recognition error at: '(.*)'$", Pattern.DOTALL);
    private static final Pattern FALTA = Pattern.compile("^missing (.+?) at (.+)$");
    private static final Pattern NO_COINCIDE = Pattern.compile("^mismatched input (.+?) expecting (.+)$");
    private static final Pattern SOBRA = Pattern.compile("^extraneous input (.+?) expecting (.+)$");
    private static final Pattern SIN_ALTERNATIVA = Pattern.compile("^no viable alternative at input (.+)$");

    /** Nombres simbólicos de tokens de greenCode.g4, como los entiende quien escribe el programa. */
    private static final Map<String, String> TOKENS = Map.ofEntries(
            Map.entry("ID_VARIABLE", "una variable (#nombre)"),
            Map.entry("ID_PARCELA", "un nombre"),
            Map.entry("LIT_CLIMA", "un número decimal"),
            Map.entry("LIT_SEMILLA", "un número entero"),
            Map.entry("LIT_CONTEXTO", "un texto entre comillas"),
            Map.entry("LIT_ACTUADOR", "encendido o apagado"),
            Map.entry("<EOF>", "el fin del programa"),
            Map.entry("'<EOF>'", "el fin del programa"));

    private static final Set<String> TIPOS = Set.of("'clima'", "'semilla'", "'actuador'", "'contexto'");
    private static final Set<String> SENTENCIAS = Set.of("'brotar'", "'nutrir'", "'emitir'", "'captar'",
            "'monitorear'", "'regar'", "'madurar'", "'fruto'");
    private static final Set<String> INICIO_EXPRESION = Set.of("ID_VARIABLE", "LIT_SEMILLA", "LIT_CLIMA", "LIT_CONTEXTO");
    private static final Set<String> OPERADORES = Set.of("'supera'", "'debajo'", "'coincide'", "'difiere'",
            "'fusion'", "'relevo'", "'+'", "'-'", "'*'", "'/'");

    private MensajesAntlr() {
    }

    public static String traducir(String mensaje) {
        if (mensaje == null) {
            return "";
        }
        Matcher m;
        if ((m = RECONOCIMIENTO.matcher(mensaje)).matches()) {
            return reconocimiento(m.group(1));
        }
        if ((m = FALTA.matcher(mensaje)).matches()) {
            return "falta " + token(m.group(1)) + " " + antesDe(token(m.group(2)));
        }
        if ((m = NO_COINCIDE.matcher(mensaje)).matches()) {
            return noCoincide(m.group(1), m.group(2));
        }
        if ((m = SOBRA.matcher(mensaje)).matches()) {
            return "sobra " + token(m.group(1)) + "; se esperaba " + esperado(m.group(2));
        }
        if ((m = SIN_ALTERNATIVA.matcher(mensaje)).matches()) {
            return "instrucción no reconocida cerca de " + token("'" + m.group(1) + "'");
        }
        return mensaje;
    }

    /** Error del lexer: un carácter o secuencia que no forma ningún token. */
    private static String reconocimiento(String texto) {
        if (texto.startsWith("\"")) {
            return "texto sin cerrar: falta la comilla \" final en la misma línea";
        }
        if (texto.startsWith("&>")) {
            return "comentario de bloque sin cerrar: falta <&";
        }
        String primero = texto.isEmpty() ? "" : texto.substring(0, 1);
        if (primero.equals("=")) {
            return "carácter no válido '=': para declarar o asignar se usa ':'";
        }
        if (!primero.isEmpty() && Character.isUpperCase(primero.charAt(0))) {
            return "carácter no válido '" + primero + "': las palabras reservadas y los nombres van en minúsculas";
        }
        return "carácter no válido '" + texto + "'";
    }

    private static String noCoincide(String encontrado, String esperado) {
        Set<String> conjunto = conjunto(esperado);
        if (encontrado.equals("'<EOF>'") && conjunto.contains("'parcela'")) {
            return "el programa está vacío: debe empezar con 'parcela' (o con sus injertos)";
        }
        if (conjunto.size() == 1 && conjunto.contains("<EOF>")) {
            String extra = encontrado.equals("'injerto'") ? " Los injertos se declaran antes de la parcela." : "";
            return "hay código después de 'cosecha': " + token(encontrado) + "." + extra;
        }
        String texto = "se encontró " + token(encontrado) + ", pero se esperaba " + esperado(esperado);
        if (encontrado.equals("','") && conjunto.contains("';'")) {
            texto += " (los decimales se escriben con punto: 2.5)";
        }
        return texto;
    }

    /** Describe un conjunto "expecting" con palabras en lugar de nombres internos de tokens. */
    private static String esperado(String crudo) {
        Set<String> c = conjunto(crudo);
        if (c.equals(TIPOS)) {
            return "un tipo (clima, semilla, actuador o contexto)";
        }
        if (c.containsAll(INICIO_EXPRESION)) {
            return "un valor, una variable o una expresión";
        }
        if (c.containsAll(SENTENCIAS)) {
            return "una sentencia o ']'";
        }
        if (c.containsAll(OPERADORES) && c.contains("';'")) {
            return "un operador o ';'";
        }
        List<String> partes = new ArrayList<>();
        for (String t : c) {
            partes.add(token(t));
        }
        if (partes.size() == 1) {
            return partes.get(0);
        }
        return "uno de: " + String.join(", ", partes);
    }

    /** "antes de el fin..." se contrae a "antes del fin...". */
    private static String antesDe(String texto) {
        return texto.startsWith("el ") ? "antes del " + texto.substring(3) : "antes de " + texto;
    }

    private static Set<String> conjunto(String crudo) {
        String s = crudo.trim();
        if (s.startsWith("{") && s.endsWith("}")) {
            s = s.substring(1, s.length() - 1);
        }
        Set<String> resultado = new LinkedHashSet<>();
        for (String parte : s.split(",\\s*")) {
            if (!parte.isBlank()) {
                resultado.add(parte.trim());
            }
        }
        return resultado;
    }

    private static String token(String t) {
        return TOKENS.getOrDefault(t.trim(), t.trim());
    }
}
