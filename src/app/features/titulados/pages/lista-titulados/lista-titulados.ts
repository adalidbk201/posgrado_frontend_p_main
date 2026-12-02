
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, switchMap, timer } from 'rxjs';
import { Router } from '@angular/router';

import { PersonasService } from '../../../personas/services/personas.service';
import { Persona } from '../../../personas/models/persona.interface';

interface SolicitudPersonas {
  pagina: number;
  buscar: string;
  espera: number;
}

@Component({
  imports: [],
  selector: 'app-lista-titulados',
  styleUrl: './lista-titulados.scss',
  templateUrl: './lista-titulados.html',
})
export class ListaTitulados {

  private readonly personasService = inject(PersonasService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  // =========================
  // ESTADO DE LA LISTA
  // =========================

  readonly personas = signal<Persona[]>([]);

  readonly paginaActual = signal(1);

  readonly registrosPorPagina = signal(10);

  readonly totalBackend = signal(0);

  readonly cargando = signal(false);

  readonly terminoBuscar = signal('');

  // =========================
  // PAGINACIÓN
  // =========================

  readonly totalPersonas = computed(() => this.totalBackend());

  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalBackend() / this.registrosPorPagina())
  );

  readonly paginas = computed(() =>
    Array.from(
      { length: this.totalPaginas() },
      (_, i) => i + 1
    )
  );

  readonly Math = Math;

  // La lista recibida del backend ya está paginada y filtrada.
  readonly listPersonas = computed(() => this.personas());

  // =========================
  // CONTROL DE SOLICITUDES
  // =========================

  private readonly solicitudesPersonas = new Subject<SolicitudPersonas>();

  constructor() {

    this.solicitudesPersonas.pipe(

      switchMap(({ pagina, buscar, espera }) =>
        timer(espera).pipe(

          switchMap(() =>
            this.personasService.getPersonasBuscar(
              pagina,
              this.registrosPorPagina(),
              buscar
            )
          ),

          catchError(error => {
            console.error('Error al cargar titulados:', error);
            this.cargando.set(false);
            return EMPTY;
          })

        )
      ),

      takeUntilDestroyed(this.destroyRef)

    ).subscribe(respuesta => {

      // Reemplazar los registros de la página actual.
      this.personas.set(respuesta.Data.filas);

      // Total real devuelto por Django.
      this.totalBackend.set(respuesta.Data.total);

      this.cargando.set(false);

    });

    // Primera carga.
    this.cargarPersonas(1);
  }

  // =========================
  // CARGAR PERSONAS
  // =========================

  private cargarPersonas(pagina: number, espera = 0): void {

    this.cargando.set(true);

    this.solicitudesPersonas.next({
      pagina,
      buscar: this.terminoBuscar().trim(),
      espera
    });
  }

  // =========================
  // BÚSQUEDA BACKEND
  // =========================

  ejecutarBusqueda(termino: string): void {

    this.terminoBuscar.set(termino);

    this.paginaActual.set(1);

    // Esperar 300 ms antes de consultar Django.
    this.cargarPersonas(1, 300);
  }

  limpiarBusqueda(): void {

    this.terminoBuscar.set('');

    this.paginaActual.set(1);

    this.cargarPersonas(1);
  }

  // =========================
  // CAMBIAR PÁGINA
  // =========================

  irPagina(pagina: number): void {

    if (
      pagina < 1 ||
      pagina > this.totalPaginas() ||
      pagina === this.paginaActual() ||
      this.cargando()
    ) {
      return;
    }

    this.paginaActual.set(pagina);

    this.cargarPersonas(pagina);
  }

  paginaAnterior(): void {
    this.irPagina(this.paginaActual() - 1);
  }

  paginaSiguiente(): void {
    this.irPagina(this.paginaActual() + 1);
  }

  cambiarLimite(limite: number): void {

    this.registrosPorPagina.set(limite);

    this.paginaActual.set(1);

    this.cargarPersonas(1);
  }

  // =========================
  // INICIALES DEL AVATAR
  // =========================

  getInitials(nombres: string, apellido: string): string {

    const nombre = nombres?.charAt(0)?.toUpperCase() || '';
    const apell = apellido?.charAt(0)?.toUpperCase() || '';

    return `${nombre}${apell}`;
  }

  // =========================
  // NAVEGACIÓN
  // =========================

  crearPersona(): void {
    this.router.navigate(['/dashboard/personas/crear']);
  }

  editarPersona(id: string): void {
    this.router.navigate(['/dashboard/personas/editar', id]);
  }

  // =========================
  // ELIMINACIÓN
  // =========================

  readonly personaEliminarId = signal<string | null>(null);

  seleccionarPersonaEliminar(id: string): void {
    this.personaEliminarId.set(id);
  }

  confirmarEliminacion(): void {

    const id = this.personaEliminarId();

    if (!id) return;

    this.personasService.eliminarPersona(id).subscribe({

      next: () => {

        console.log('Persona eliminada correctamente');

        this.personaEliminarId.set(null);

        // Volver a la primera página para actualizar los resultados.
        this.paginaActual.set(1);

        this.cargarPersonas(1);
      },

      error: error => {
        console.error('Error al eliminar la persona:', error);
      }

    });
  }
}
