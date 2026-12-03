import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { ComunicadosService } from '../../services/comunicados.service';
import { Router } from '@angular/router';
import { Comunicado } from '../../models/comunicado.interface';
import { LowerCasePipe } from '@angular/common';
import { environment } from '../../../../../environment/environment';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-lista-comunicados',
  imports: [LowerCasePipe],
  templateUrl: './lista-comunicados.html',
  styleUrl: './lista-comunicados.scss',
})
export class ListaComunicados {

  private toast = inject(ToastService);
  private readonly comunicadosService = inject(ComunicadosService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly urlFoto = `${environment.API}/uploads/comunicados/`;

  // =========================
  // PAGINACIÓN Y BÚSQUEDA
  // =========================

  readonly comunicados = signal<Comunicado[]>([]);
  readonly paginaActual = signal(1);
  readonly registrosPorPagina = signal(10);
  readonly totalBackend = signal(0);
  readonly cargando = signal(false);
  readonly terminoBuscar = signal('');

  private readonly busqueda$ = new Subject<string>();

  // Identifica la última solicitud para evitar que una respuesta
  // anterior sobrescriba los resultados de una búsqueda más reciente.
  private solicitudActual = 0;

  // Registros que se muestran en la tabla.
  // El backend ya devuelve únicamente los registros de la página.
  readonly listComunicados = computed(() => this.comunicados());

  // Total real de registros encontrados en Django.
  readonly totalComunicados = computed(() => this.totalBackend());

  // Cantidad total de páginas.
  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalBackend() / this.registrosPorPagina())
  );

  // Número del primer registro mostrado.
  readonly registroInicial = computed(() =>
    this.totalBackend() === 0
      ? 0
      : (this.paginaActual() - 1) * this.registrosPorPagina() + 1
  );

  // Número del último registro mostrado.
  readonly registroFinal = computed(() =>
    Math.min(
      this.paginaActual() * this.registrosPorPagina(),
      this.totalBackend()
    )
  );

  constructor() {

    // Aplicar debounce a la búsqueda.
    this.busqueda$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(termino => {
        this.cargarComunicados(1, termino);
      });

    // Cargar la primera página.
    this.cargarComunicados(1, '');
  }

  /**
   * Ejecutar búsqueda desde el input.
   */
  ejecutarBusqueda(termino: string): void {
    this.terminoBuscar.set(termino);
    this.busqueda$.next(termino.trim());
  }

  /**
   * Solicitar comunicados al backend.
   */
  private cargarComunicados(
    pagina: number,
    buscar: string = this.terminoBuscar().trim()
  ): void {

    const solicitud = ++this.solicitudActual;

    this.cargando.set(true);

    this.comunicadosService
      .getComunicadosBuscar(pagina, this.registrosPorPagina(), buscar)
      .subscribe({

        next: (respuesta) => {

          // Ignorar respuestas de solicitudes anteriores.
          if (solicitud !== this.solicitudActual) return;

          // Reemplazar los registros por los de la página solicitada.
          this.comunicados.set(respuesta.Data.filas);

          // Actualizar el total real de registros.
          this.totalBackend.set(respuesta.Data.total);

          // Actualizar página actual.
          this.paginaActual.set(pagina);

          this.cargando.set(false);
        },

        error: (error) => {

          if (solicitud !== this.solicitudActual) return;

          console.error('Error al cargar comunicados:', error);

          this.comunicados.set([]);
          this.totalBackend.set(0);
          this.cargando.set(false);

          this.toast.error('No se pudieron cargar los comunicados.');
        },

      });
  }

  /**
   * Cambiar a una página específica.
   */
  cambiarPagina(pagina: number): void {

    if (this.cargando()) return;

    if (pagina < 1 || pagina > this.totalPaginas()) return;

    if (pagina === this.paginaActual()) return;

    this.cargarComunicados(pagina);
  }

  paginaAnterior(): void {
    this.cambiarPagina(this.paginaActual() - 1);
  }

  paginaSiguiente(): void {
    this.cambiarPagina(this.paginaActual() + 1);
  }

  /**
   * Recargar la primera página después de una modificación.
   */
  private recargarComunicados(): void {
    this.cargarComunicados(1);
  }

  // =========================
  // NAVEGACIÓN Y ELIMINACIÓN
  // =========================

  crearComunicado(): void {
    this.router.navigate(['/dashboard/comunicados/crear']);
  }

  editarComunicado(id: string): void {
    this.router.navigate(['/dashboard/comunicados/editar', id]);
  }

  /** Eliminar comunicado */
  readonly comunicadoEliminarId = signal<string | null>(null);

  seleccionarComunicadoEliminar(id: string): void {
    this.comunicadoEliminarId.set(id);
  }

  confirmarEliminacion(): void {
    const id = this.comunicadoEliminarId();
    if (!id) return;

    this.comunicadosService.eliminarComunicado(id).subscribe({
      next: () => {
        console.log('Comunicado eliminado correctamente');

        this.recargarComunicados();
        this.comunicadoEliminarId.set(null);
      },
      error: (error) => {
        console.error('Error al eliminar el comunicado:', error);
      },
    });
  }

  // =========================
  // ACTIVAR / DESACTIVAR
  // =========================

  readonly comunicadoActivarId = signal<string | null>(null);

  seleccionarComunicadoActivar(id: string): void {
    this.comunicadoActivarId.set(id);
  }

  readonly comunicadoDesactivarId = signal<string | null>(null);

  seleccionarComunicadoDesactivar(id: string): void {
    this.comunicadoDesactivarId.set(id);
  }

  confirmarActivar(): void {
    const id = this.comunicadoActivarId();
    if (!id) return;

    this.comunicadosService.activarComunicado(id).subscribe({
      next: () => {
        console.log('Comunicado activado correctamente');

        this.toast.exito('Comunicado activado correctamente.');
        this.cerrarModal('modalActivar');

        this.recargarComunicados();
        this.comunicadoActivarId.set(null);
      },
      error: (err) => {
        console.error('Error al activar el comunicado:', err);

        const msg = err?.error?.Errores?.estado
          || err?.error?.Message
          || err?.message
          || 'Error al activar el comunicado.';

        this.toast.error(msg);
      },
    });
  }

  confirmarDesactivar(): void {
    const id = this.comunicadoDesactivarId();
    if (!id) return;

    this.comunicadosService.desactivarComunicado(id).subscribe({
      next: () => {
        console.log('Comunicado desactivado correctamente');

        this.toast.exito('Comunicado desactivado correctamente.');
        this.cerrarModal('modalDesactivar');

        this.recargarComunicados();
        this.comunicadoDesactivarId.set(null);
      },
      error: (err) => {
        console.error('Error al desactivar el comunicado:', err);

        const msg = err?.error?.Errores?.estado
          || err?.error?.Message
          || err?.message
          || 'Error al desactivar el comunicado.';

        this.toast.error(msg);
      },
    });
  }

  // =========================
  // MODALES
  // =========================

  /** Cierra el modal de Bootstrap 4 de forma segura */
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