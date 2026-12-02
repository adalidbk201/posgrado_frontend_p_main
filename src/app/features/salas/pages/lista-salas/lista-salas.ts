import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, switchMap, timer } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { SalasService } from '../../services/salas.service';
import { Sala } from '../../models/sala.interface';
import { ToastService } from '../../../../core/services/toast.service';
import { map } from 'rxjs';
@Component({
  imports: [],
  selector: 'app-lista-salas',
  styleUrl: './lista-salas.scss',
  templateUrl: './lista-salas.html',
})
export class ListaSalas {

  private readonly toast = inject(ToastService);
  private readonly salasService = inject(SalasService);
  private readonly router = inject(Router);

  // =========================
  // PAGINACIÓN Y BÚSQUEDA
  // =========================

  /** Registros de la página actual */
  readonly salas = signal<Sala[]>([]);

  /** Página que se está mostrando */
  readonly paginaActual = signal(1);

  /** Total de registros devuelto por Django */
  readonly totalBackend = signal(0);

  /** Cantidad de registros por página */
  readonly registrosPorPagina = signal(10);

  /** Estado de carga */
  readonly cargando = signal(false);

  /** Texto del buscador */
  readonly terminoBuscar = signal('');

  /** Total de páginas */
  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalBackend() / this.registrosPorPagina())
  );

  /** Primer registro mostrado */
  readonly registroInicial = computed(() =>
    this.totalBackend() === 0
      ? 0
      : (this.paginaActual() - 1) * this.registrosPorPagina() + 1
  );

  /** Último registro mostrado */
  readonly registroFinal = computed(() =>
    Math.min(
      this.paginaActual() * this.registrosPorPagina(),
      this.totalBackend()
    )
  );

  /** Números de página visibles */
  readonly paginasVisibles = computed(() => {
    const total = this.totalPaginas();
    const actual = this.paginaActual();

    const inicio = Math.max(1, actual - 2);
    const fin = Math.min(total, inicio + 4);
    const inicioAjustado = Math.max(1, fin - 4);

    return Array.from(
      { length: fin - inicioAjustado + 1 },
      (_, i) => inicioAjustado + i
    );
  });

  /** Lista que utiliza la tabla */
  readonly listSalas = computed(() => this.salas());

  /** Total de salas encontradas */
  readonly totalSalas = computed(() => this.totalBackend());

  /**
   * Subject que controla las solicitudes de búsqueda y paginación.
   * switchMap cancela solicitudes anteriores cuando llega una nueva.
   */
  private readonly solicitudes$ = new Subject<{
    pagina: number;
    buscar: string;
    espera: number;
  }>();

  constructor() {
    this.solicitudes$
      .pipe(
        switchMap(({ pagina, buscar, espera }) =>
          timer(espera).pipe(
            switchMap(() =>
              this.salasService.getSalasBuscar(
                pagina,
                this.registrosPorPagina(),
                buscar
              ).pipe(
                map(respuesta => ({
                  respuesta,
                  paginaSolicitada: pagina
                }))
              )
            ),
            catchError((err) => {
              console.error('Error al cargar las salas:', err);
              this.toast.error('No se pudieron cargar las salas.');
              this.cargando.set(false);
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed()
      )
      .subscribe(({ respuesta, paginaSolicitada }) => {

        this.salas.set(respuesta.Data.filas);

        this.totalBackend.set(respuesta.Data.total);

        // Actualizar con la página que realmente se solicitó
        const totalPaginas = Math.ceil(
          respuesta.Data.total / this.registrosPorPagina()
        );

        this.paginaActual.set(
          totalPaginas > 0
            ? Math.min(paginaSolicitada, totalPaginas)
            : 1
        );

        this.cargando.set(false);
      });

    // Cargar la primera página
    this.cargarSalas(1);
  }

  /**
   * Solicita una página al backend.
   * espera = 300 para búsquedas y 0 para paginación normal.
   */
  private cargarSalas(pagina: number, espera = 0): void {
    this.cargando.set(true);

    this.solicitudes$.next({
      pagina,
      buscar: this.terminoBuscar().trim(),
      espera,
    });
  }

  /** Ejecutar búsqueda global en Django */
  ejecutarBusqueda(termino: string): void {
    this.terminoBuscar.set(termino);
    this.cargarSalas(1, 300);
  }

  /** Cambiar a una página específica */
  irPagina(pagina: number): void {
    if (
      pagina < 1 ||
      pagina > this.totalPaginas() ||
      pagina === this.paginaActual() ||
      this.cargando()
    ) {
      return;
    }

    this.cargarSalas(pagina);
  }

  /** Página anterior */
  paginaAnterior(): void {
    this.irPagina(this.paginaActual() - 1);
  }

  /** Página siguiente */
  paginaSiguiente(): void {
    this.irPagina(this.paginaActual() + 1);
  }

  /** Cambiar cantidad de registros por página */
  cambiarTamanoPagina(limite: number | string): void {
    this.registrosPorPagina.set(Number(limite));
    this.cargarSalas(1);
  }

  /** Recargar la página actual después de una operación */
  private recargarSalas(): void {
    this.cargarSalas(this.paginaActual());
  }

  // =========================
  // NAVEGACIÓN
  // =========================

  crearSala(): void {
    this.router.navigate(['/dashboard/salas/crear']);
  }

  editarSala(id: string, nombre_sala: string): void {
    this.router.navigate(['/dashboard/salas/editar', id, nombre_sala]);
  }

  // =========================
  // ELIMINAR SALA
  // =========================

  readonly salaEliminarId = signal<string | null>(null);

  seleccionarSalaEliminar(id: string): void {
    this.salaEliminarId.set(id);
  }

  confirmarEliminacion(): void {
    const id = this.salaEliminarId();
    if (!id) return;

    this.salasService.eliminarSala(id).subscribe({
      next: () => {
        this.toast.exito('Sala eliminada correctamente.');
        this.cerrarModal('modalRestaurar');
        this.salaEliminarId.set(null);
        this.recargarSalas();
      },
      error: (err) => {
        console.error('Error al eliminar la sala:', err);
        this.toast.error('Primero debe resetear la Sala.');
      },
    });
  }

  // =========================
  // RESETEAR SALA
  // =========================

  readonly salaResetearId = signal<string | null>(null);

  seleccionarSalaResetear(id: string): void {
    this.salaResetearId.set(id);
  }

  confirmarResetear(): void {
    const id = this.salaResetearId();
    if (!id) return;

    this.salasService.resetearSala(id).subscribe({
      next: () => {
        this.toast.exito('Sala reseteada correctamente.');
        this.cerrarModal('modalRestaurar');
        this.salaResetearId.set(null);
        this.recargarSalas();
      },
      error: (err) => {
        console.error('Error al resetear la sala:', err);
        this.toast.error('No se pudo resetear la sala.');
      },
    });
  }

  // =========================
  // ACTIVAR SALA
  // =========================

  readonly salaActivarId = signal<string | null>(null);

  seleccionarSalaActivar(id: string): void {
    this.salaActivarId.set(id);
  }

  confirmarActivar(): void {
    const id = this.salaActivarId();
    if (!id) return;

    this.salasService.activarSala(id).subscribe({
      next: () => {
        this.toast.exito('Sala activada correctamente.');
        this.cerrarModal('modalRestaurar');
        this.salaActivarId.set(null);
        this.recargarSalas();
      },
      error: (err) => {
        console.error('Error al activar la sala:', err);

        const msg =
          err?.error?.Errores?.estado ||
          err?.error?.message ||
          err?.message ||
          'Error al activar la sala.';

        this.toast.error(msg);
      },
    });
  }

  // =========================
  // DESACTIVAR SALA
  // =========================

  readonly salaDesactivarId = signal<string | null>(null);

  seleccionarSalaDesactivar(id: string): void {
    this.salaDesactivarId.set(id);
  }

  confirmarDesactivar(): void {
    const id = this.salaDesactivarId();
    if (!id) return;

    this.salasService.desactivarSala(id).subscribe({
      next: () => {
        this.toast.exito('Sala desactivada correctamente.');
        this.cerrarModal('modalRestaurar');
        this.salaDesactivarId.set(null);
        this.recargarSalas();
      },
      error: (err) => {
        console.error('Error al desactivar la sala:', err);

        const msg =
          err?.error?.Errores?.estado ||
          err?.error?.message ||
          err?.message ||
          'Error al desactivar la sala.';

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

    const backdrops = document.querySelectorAll('.modal-backdrop');
    backdrops.forEach(backdrop => backdrop.remove());

    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }
}