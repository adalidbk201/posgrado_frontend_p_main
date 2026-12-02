
import {
  Component,
  computed,
  DestroyRef,
  inject,
  signal
} from '@angular/core';
import { Router } from '@angular/router';
import { Subject, of, timer } from 'rxjs';
import {
  catchError,
  finalize,
  switchMap
} from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { MencionesService } from '../../services/menciones.service';
import { Mencion } from '../../models/mencion.interface';

interface SolicitudMenciones {
  pagina: number;
  buscar: string;
  debounce: boolean;
}

@Component({
  selector: 'app-lista-menciones',
  imports: [],
  templateUrl: './lista-menciones.html',
  styleUrl: './lista-menciones.scss',
})
export class ListaMenciones {

  private readonly mencionesService = inject(MencionesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  // ==========================================
  // CLASIFICACIÓN VISUAL DE LAS MENCIONES
  // ==========================================

  isGeneralMencion(mencion: string): boolean {
    const texto = mencion?.toLowerCase() || '';

    return texto.includes('general') ||
           texto.includes('única') ||
           texto.includes('unica');
  }

  getMencionType(mencion: string): string {
    const mencionLower = mencion?.toLowerCase() || '';

    if (
      mencionLower.includes('general') ||
      mencionLower.includes('única')
    ) {
      return 'general';
    }

    if (
      mencionLower.includes('tecnología') ||
      mencionLower.includes('digital') ||
      mencionLower.includes('inteligencia') ||
      mencionLower.includes('machine learning') ||
      mencionLower.includes('data science') ||
      mencionLower.includes('web')
    ) {
      return 'tech';
    }

    if (
      mencionLower.includes('gestión') ||
      mencionLower.includes('administración') ||
      mencionLower.includes('logística') ||
      mencionLower.includes('negocios')
    ) {
      return 'business';
    }

    if (
      mencionLower.includes('ingeniería') ||
      mencionLower.includes('sanitaria')
    ) {
      return 'engineering';
    }

    if (
      mencionLower.includes('docencia') ||
      mencionLower.includes('educación') ||
      mencionLower.includes('curricular')
    ) {
      return 'education';
    }

    if (
      mencionLower.includes('neuromarketing') ||
      mencionLower.includes('marketing')
    ) {
      return 'marketing';
    }

    return 'default';
  }

  getMencionCategory(mencion: string): string {
    const mencionLower = mencion?.toLowerCase() || '';

    if (
      mencionLower.includes('tecnología') ||
      mencionLower.includes('digital') ||
      mencionLower.includes('inteligencia') ||
      mencionLower.includes('machine learning') ||
      mencionLower.includes('data science') ||
      mencionLower.includes('web')
    ) {
      return 'Tecnología';
    }

    if (
      mencionLower.includes('gestión') ||
      mencionLower.includes('administración') ||
      mencionLower.includes('logística') ||
      mencionLower.includes('negocios')
    ) {
      return 'Administración';
    }

    if (
      mencionLower.includes('ingeniería') ||
      mencionLower.includes('sanitaria')
    ) {
      return 'Ingeniería';
    }

    if (
      mencionLower.includes('docencia') ||
      mencionLower.includes('educación') ||
      mencionLower.includes('curricular')
    ) {
      return 'Educación';
    }

    if (
      mencionLower.includes('neuromarketing') ||
      mencionLower.includes('marketing')
    ) {
      return 'Marketing';
    }

    return 'General';
  }

  // ==========================================
  // PAGINACIÓN Y BÚSQUEDA
  // ==========================================

  readonly menciones = signal<Mencion[]>([]);

  readonly paginaActual = signal(1);

  readonly registrosPorPagina = signal(10);

  readonly totalBackend = signal(0);

  readonly cargando = signal(false);

  readonly terminoBuscar = signal('');

  // Lista que se muestra directamente en la tabla.
  readonly listMenciones = computed(() => this.menciones());

  // Total de registros devueltos por Django.
  readonly totalMenciones = computed(() => this.totalBackend());

  // Cantidad total de páginas.
  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalBackend() / this.registrosPorPagina())
  );

  // Primer registro mostrado.
  readonly registroInicial = computed(() =>
    this.totalBackend() === 0
      ? 0
      : (this.paginaActual() - 1) * this.registrosPorPagina() + 1
  );

  // Último registro mostrado.
  readonly registroFinal = computed(() =>
    Math.min(
      this.paginaActual() * this.registrosPorPagina(),
      this.totalBackend()
    )
  );

  // Números de páginas visibles.
  readonly paginasVisibles = computed(() => {
    const total = this.totalPaginas();
    const actual = this.paginaActual();

    const inicio = Math.max(1, actual - 2);
    const fin = Math.min(total, inicio + 4);

    const inicioAjustado = Math.max(1, fin - 4);

    return Array.from(
      { length: fin - inicioAjustado + 1 },
      (_, index) => inicioAjustado + index
    );
  });

  // Solicitudes al backend.
  private readonly solicitudes$ = new Subject<SolicitudMenciones>();

  constructor() {

    this.solicitudes$
      .pipe(
        switchMap(({ pagina, buscar, debounce }) => {

          this.cargando.set(true);

          const espera$ = debounce ? timer(300) : of(0);

          return espera$.pipe(
            switchMap(() =>
              this.mencionesService.getMencionesBuscar(
                pagina,
                this.registrosPorPagina(),
                buscar
              )
            ),
            catchError(error => {
              console.error('Error al cargar menciones:', error);
              return of(null);
            }),
            finalize(() => this.cargando.set(false))
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(respuesta => {

        if (!respuesta) return;

        this.menciones.set(respuesta.Data.filas);

        this.totalBackend.set(respuesta.Data.total);

        this.paginaActual.set(
          this.paginaActual()
        );
      });

    // Primera carga.
    this.cargarMenciones(1);
  }

  /**
   * Solicita una página al backend.
   */
  cargarMenciones(pagina: number, debounce = false): void {

    this.solicitudes$.next({
      pagina,
      buscar: this.terminoBuscar().trim(),
      debounce
    });

    // Actualizamos la página solicitada.
    this.paginaActual.set(pagina);
  }

  /**
   * Ejecuta la búsqueda global con debounce.
   */
  ejecutarBusqueda(termino: string): void {

    this.terminoBuscar.set(termino);

    // Cada búsqueda comienza desde la primera página.
    this.cargarMenciones(1, true);
  }

  /**
   * Cambia la cantidad de registros por página.
   */
  cambiarTamanoPagina(tamano: number): void {

    this.registrosPorPagina.set(tamano);

    this.cargarMenciones(1);
  }

  /**
   * Navega a una página específica.
   */
  irPagina(pagina: number): void {

    if (
      pagina < 1 ||
      pagina > this.totalPaginas() ||
      pagina === this.paginaActual() ||
      this.cargando()
    ) {
      return;
    }

    this.cargarMenciones(pagina);
  }

  paginaAnterior(): void {
    this.irPagina(this.paginaActual() - 1);
  }

  paginaSiguiente(): void {
    this.irPagina(this.paginaActual() + 1);
  }

  // ==========================================
  // NAVEGACIÓN
  // ==========================================

  crearMencion(): void {
    this.router.navigate(['/dashboard/menciones/crear']);
  }

  editarMencion(id: number): void {
    this.router.navigate(['/dashboard/menciones/editar', id]);
  }

  // ==========================================
  // ELIMINACIÓN
  // ==========================================

  readonly mencionEliminarId = signal<number | null>(null);

  seleccionarMencionEliminar(id: number): void {
    this.mencionEliminarId.set(id);
  }

  confirmarEliminacion(): void {

    const id = this.mencionEliminarId();

    if (!id) return;

    this.mencionesService.eliminarMencion(id).subscribe({

      next: () => {

        console.log('Mención eliminada correctamente');

        this.mencionEliminarId.set(null);

        // Recargar la página actual.
        this.cargarMenciones(this.paginaActual());
      },

      error: error => {
        console.error('Error al eliminar la mención:', error);
      }

    });
  }
}
