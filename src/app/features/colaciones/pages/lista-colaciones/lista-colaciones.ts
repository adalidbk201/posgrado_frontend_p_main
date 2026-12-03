import {
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, switchMap, tap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ColacionesService } from '../../services/colaciones.service';
import { Colacion } from '../../models/colacion.interface';
import { ToastService } from '../../../../core/services/toast.service';

interface SolicitudColaciones {
  pagina: number;
  limite: number;
  buscar: string;
  espera: number;
}

@Component({
  selector: 'app-lista-colaciones',
  imports: [],
  templateUrl: './lista-colaciones.html',
  styleUrl: './lista-colaciones.scss',
})
export class ListaColaciones {
  private readonly toast = inject(ToastService);
  private readonly colacionesService = inject(ColacionesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly solicitudesColaciones = new Subject<SolicitudColaciones>();

  // =========================
  // ESTADO DE LA LISTA
  // =========================

  readonly colaciones = signal<Colacion[]>([]);
  readonly paginaActual = signal(1);
  readonly registrosPorPagina = signal(10);
  readonly totalBackend = signal(0);
  readonly cargando = signal(false);
  readonly terminoBuscar = signal('');

  readonly listColaciones = computed(() => this.colaciones());

  readonly totalColaciones = computed(() => this.totalBackend());

  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalBackend() / this.registrosPorPagina())
  );

  readonly paginas = computed(() =>
    Array.from(
      { length: this.totalPaginas() },
      (_, indice) => indice + 1
    )
  );

  readonly Math = Math;

  constructor() {
    this.solicitudesColaciones
      .pipe(
        tap(() => this.cargando.set(true)),

        switchMap(({ pagina, limite, buscar, espera }) =>
          timer(espera).pipe(
            switchMap(() =>
              this.colacionesService.getColacionesBuscar(
                pagina,
                limite,
                buscar
              )
            ),

            catchError((error) => {
              console.error('Error al cargar las colaciones:', error);
              this.cargando.set(false);
              return EMPTY;
            })
          )
        ),

        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((respuesta) => {
        // Reemplazamos los registros de la página anterior.
        this.colaciones.set(respuesta.Data.filas);

        this.totalBackend.set(respuesta.Data.total);
        this.cargando.set(false);

        // Si la página solicitada ya no existe, volvemos a la primera.
        const paginasTotales = Math.ceil(
          respuesta.Data.total / this.registrosPorPagina()
        );

        if (
          this.paginaActual() > paginasTotales &&
          this.paginaActual() > 1
        ) {
          this.cargarColaciones(1);
        }
      });

    this.cargarColaciones(1);
  }

  // =========================
  // CARGA Y BÚSQUEDA
  // =========================

  private cargarColaciones(
    pagina: number,
    espera = 0
  ): void {
    this.solicitudesColaciones.next({
      pagina,
      limite: this.registrosPorPagina(),
      buscar: this.terminoBuscar().trim(),
      espera,
    });

    this.paginaActual.set(pagina);
  }

  ejecutarBusqueda(termino: string): void {
    this.terminoBuscar.set(termino);
    this.cargarColaciones(1, 300);
  }

  limpiarBusqueda(): void {
    this.terminoBuscar.set('');
    this.cargarColaciones(1);
  }

  cambiarPagina(pagina: number): void {
    if (
      this.cargando() ||
      pagina < 1 ||
      pagina > this.totalPaginas() ||
      pagina === this.paginaActual()
    ) {
      return;
    }

    this.cargarColaciones(pagina);
  }

  cambiarLimite(limite: number): void {
    if (!limite || limite < 1) return;

    this.registrosPorPagina.set(limite);
    this.cargarColaciones(1);
  }

  // =========================
  // NAVEGACIÓN
  // =========================

  crearColacion(): void {
    this.router.navigate(['/dashboard/colaciones/crear']);
  }

  editarColacion(id: string): void {
    this.router.navigate(['/dashboard/colaciones/editar', id]);
  }

  // =========================
  // ELIMINAR COLACIÓN
  // =========================

  readonly colacionEliminarId = signal<string | null>(null);

  seleccionarColacionEliminar(id: string): void {
    this.colacionEliminarId.set(id);
  }

  confirmarEliminacion(): void {
    const id = this.colacionEliminarId();
    if (!id) return;

    this.colacionesService.eliminarColacion(id).subscribe({
      next: () => {
        console.log('Colación eliminada correctamente');

        this.toast.exito('Colación eliminada correctamente.');
        this.cerrarModal('modalEliminar');

        this.colacionEliminarId.set(null);
        this.cargarColaciones(1);
      },
      error: (err) => {
        console.error('Error al eliminar la colación:', err);

        this.toast.error(
          'Error al eliminar la colación o ya tiene asignación de butacas.'
        );
      },
    });
  }

  // =========================
  // ACTIVAR / DESACTIVAR
  // =========================

  readonly colacionActivarId = signal<string | null>(null);
  readonly colacionDesactivarId = signal<string | null>(null);

  seleccionarColacionActivar(id: string): void {
    this.colacionActivarId.set(id);
  }

  seleccionarColacionDesactivar(id: string): void {
    this.colacionDesactivarId.set(id);
  }

  confirmarActivar(): void {
    const id = this.colacionActivarId();
    if (!id) return;

    this.colacionesService.activarColacion(id).subscribe({
      next: () => {
        console.log('Colación activada correctamente');

        this.toast.exito('Colación activada correctamente.');
        this.cerrarModal('modalActivar');

        this.colacionActivarId.set(null);
        this.cargarColaciones(1);
      },
      error: (err) => {
        console.error('Error al activar la colación:', err);

        const msg =
          err?.error?.Errores?.estado ||
          err?.error?.Message ||
          err?.message ||
          'Error al activar la colación.';

        this.toast.error(msg);
      },
    });
  }

  confirmarDesactivar(): void {
    const id = this.colacionDesactivarId();
    if (!id) return;

    this.colacionesService.desactivarColacion(id).subscribe({
      next: () => {
        console.log('Colación desactivada correctamente');

        this.toast.exito('Colación desactivada correctamente.');
        this.cerrarModal('modalDesactivar');

        // Corregido: limpiamos el ID de desactivación.
        this.colacionDesactivarId.set(null);
        this.cargarColaciones(1);
      },
      error: (err) => {
        console.error('Error al desactivar la colación:', err);

        const msg =
          err?.error?.Errores?.estado ||
          err?.error?.Message ||
          err?.message ||
          'Error al desactivar la colación.';

        this.toast.error(msg);
      },
    });
  }

  // =========================
  // CERRAR MODALES
  // =========================

  cerrarModal(idModal: string): void {
    const modal = document.getElementById(idModal);
    if (!modal) return;

    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    modal.style.display = 'none';

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.remove();
    });

    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }
}