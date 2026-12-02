
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, timer, EMPTY } from 'rxjs';
import { switchMap, tap, catchError, finalize } from 'rxjs/operators';

import { PersonasService } from '../../services/personas.service';
import { Persona } from '../../models/persona.interface';

@Component({
  imports: [],
  selector: 'app-lista-personas',
  styleUrl: './lista-personas.scss',
  templateUrl: './lista-personas.html',
})
export class ListaPersonas {

  // =========================
  // INYECCIONES
  // =========================

  private readonly personasService = inject(PersonasService);
  private readonly router = inject(Router);

  // =========================
  // CLASES VISUALES
  // =========================

  getInitials(nombres: string, apellido: string): string {
    const nombre = nombres?.charAt(0)?.toUpperCase() || '';
    const apell = apellido?.charAt(0)?.toUpperCase() || '';

    return `${nombre}${apell}`;
  }

  // =========================
  // PAGINACIÓN
  // =========================

  // Personas de la página actual
  readonly personas = signal<Persona[]>([]);

  readonly paginaActual = signal(1);

  readonly registrosPorPagina = signal(10);

  // Total real de registros devueltos por Django
  readonly totalBackend = signal(0);

  readonly cargando = signal(false);

  readonly terminoBuscar = signal('');

  readonly totalPaginas = computed(() =>
    Math.ceil(
      this.totalBackend() / this.registrosPorPagina()
    )
  );

  // Máximo 5 números de página visibles
  readonly paginasVisibles = computed(() => {

    const total = this.totalPaginas();
    const actual = this.paginaActual();

    const maxVisible = 5;

    let inicio = Math.max(1, actual - 2);

    let fin = Math.min(
      total,
      inicio + maxVisible - 1
    );

    inicio = Math.max(
      1,
      fin - maxVisible + 1
    );

    return Array.from(
      { length: fin - inicio + 1 },
      (_, index) => inicio + index
    );
  });

  // Primer registro mostrado
  readonly registroInicial = computed(() => {

    if (this.totalBackend() === 0) return 0;

    return (
      (this.paginaActual() - 1) *
      this.registrosPorPagina()
    ) + 1;
  });

  // Último registro mostrado
  readonly registroFinal = computed(() =>
    Math.min(
      this.paginaActual() * this.registrosPorPagina(),
      this.totalBackend()
    )
  );

  // =========================
  // BÚSQUEDA GLOBAL
  // =========================

  // Django ya devuelve los registros filtrados
  readonly listPersonas = computed(() =>
    this.personas()
  );

  readonly totalPersonas = computed(() =>
    this.totalBackend()
  );

  // =========================
  // CONTROL DE PETICIONES
  // =========================

  private readonly solicitudes = new Subject<{
    pagina: number;
    buscar: string;
    debounce: boolean;
  }>();

  constructor() {

    this.solicitudes.pipe(

      switchMap(({ pagina, buscar, debounce }) => {

        this.cargando.set(true);

        return timer(debounce ? 300 : 0).pipe(

          switchMap(() =>
            this.personasService.getPersonasBuscar(
              pagina,
              this.registrosPorPagina(),
              buscar
            )
          ),

          tap(respuesta => {

            // Reemplazar los registros de la página anterior
            this.personas.set(respuesta.Data.filas);

            // Total de resultados encontrados
            this.totalBackend.set(respuesta.Data.total);

            this.paginaActual.set(pagina);
          }),

          catchError(error => {

            console.error(
              'Error al cargar personas:',
              error
            );

            return EMPTY;
          }),

          finalize(() => {
            this.cargando.set(false);
          })

        );

      }),

      takeUntilDestroyed()

    ).subscribe();

    // Primera carga
    this.cargarPersonas(1);
  }

  // =========================
  // CARGAR PERSONAS
  // =========================

  private cargarPersonas(
    pagina: number,
    debounce = false
  ): void {

    this.solicitudes.next({
      pagina,
      buscar: this.terminoBuscar().trim(),
      debounce
    });
  }

  // =========================
  // BUSCADOR
  // =========================

  ejecutarBusqueda(termino: string): void {

    this.terminoBuscar.set(termino);

    // Buscar desde la primera página
    this.cargarPersonas(1, true);
  }

  // =========================
  // NAVEGACIÓN DE PÁGINAS
  // =========================

  paginaAnterior(): void {

    if (
      this.paginaActual() > 1 &&
      !this.cargando()
    ) {
      this.cargarPersonas(
        this.paginaActual() - 1
      );
    }
  }

  paginaSiguiente(): void {

    if (
      this.paginaActual() < this.totalPaginas() &&
      !this.cargando()
    ) {
      this.cargarPersonas(
        this.paginaActual() + 1
      );
    }
  }

  irPagina(pagina: number): void {

    if (
      pagina >= 1 &&
      pagina <= this.totalPaginas() &&
      pagina !== this.paginaActual() &&
      !this.cargando()
    ) {
      this.cargarPersonas(pagina);
    }
  }

  cambiarTamanoPagina(event: Event): void {

    const select = event.target as HTMLSelectElement;

    const nuevoTamano = Number(select.value);

    if (![10, 25, 50, 100].includes(nuevoTamano)) {
      return;
    }

    this.registrosPorPagina.set(nuevoTamano);

    this.cargarPersonas(1);
  }

  // =========================
  // NAVEGACIÓN
  // =========================

  crearPersona(): void {
    this.router.navigate([
      '/dashboard/personas/crear'
    ]);
  }

  editarPersona(id: string): void {
    this.router.navigate([
      '/dashboard/personas/editar',
      id
    ]);
  }

  volverPersona(): void {
    this.router.navigate([
      '/dashboard/personas'
    ]);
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

    if (!id || this.cargando()) return;

    this.personasService.eliminarPersona(id).subscribe({

      next: () => {

        console.log('Persona eliminada correctamente');

        const nuevoTotal = Math.max(
          0,
          this.totalBackend() - 1
        );

        const ultimaPagina = Math.max(
          1,
          Math.ceil(
            nuevoTotal / this.registrosPorPagina()
          )
        );

        const paginaDestino = Math.min(
          this.paginaActual(),
          ultimaPagina
        );

        this.personaEliminarId.set(null);

        // Recargar respetando la búsqueda actual
        this.cargarPersonas(paginaDestino);
      },

      error: error => {

        console.error(
          'Error al eliminar la persona:',
          error
        );

      }

    });
  }

}
