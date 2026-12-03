package com.greencode.api;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;

/**
 * POST /api/run (contrato en docs/api.md).
 *
 * Toda respuesta, también las de error, lleva el formato RunResponse: el frontend nunca
 * recibe la página de error genérica de Spring y siempre puede mostrar la causa en la consola.
 */
@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "http://localhost:5173")
public class RunController {

    private static final Logger log = LoggerFactory.getLogger(RunController.class);

    private final ExecutionService servicio;

    public RunController(ExecutionService servicio) {
        this.servicio = servicio;
    }

    @PostMapping("/run")
    public ResponseEntity<RunResponse> run(@RequestBody(required = false) RunRequest peticion) {
        if (peticion == null || peticion.code() == null || peticion.code().isBlank()) {
            return error(HttpStatus.BAD_REQUEST, "peticion", "El campo 'code' es obligatorio y no puede estar vacío.");
        }
        String entrada = peticion.input() == null ? "" : peticion.input();
        try {
            return ResponseEntity.ok(servicio.ejecutar(peticion.code(), entrada));
        } catch (IOException e) {
            log.error("No se pudo iniciar el intérprete", e);
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "servidor", "No se pudo iniciar el intérprete: " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "servidor", "La ejecución fue interrumpida.");
        } catch (RuntimeException e) {
            // Falla del servidor, no del programa del usuario: se registra completa en la consola de Spring.
            log.error("Error inesperado al ejecutar un programa", e);
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "servidor",
                    "Error inesperado del servidor (" + e.getClass().getSimpleName() + "): " + e.getMessage());
        }
    }

    /** Cuerpo que no es JSON válido: sin esto Spring respondería 400 con su propio formato. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<RunResponse> jsonInvalido(HttpMessageNotReadableException e) {
        return error(HttpStatus.BAD_REQUEST, "peticion", "El cuerpo de la petición no es JSON válido.");
    }

    private static ResponseEntity<RunResponse> error(HttpStatus estado, String tipo, String mensaje) {
        return ResponseEntity.status(estado).body(RunResponse.soloError(new RunError(tipo, null, null, mensaje)));
    }
}
