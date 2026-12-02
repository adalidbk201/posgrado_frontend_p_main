
import {
  Component,
  computed,
  DestroyRef,
  inject,
  signal
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  EMPTY,
  Subject,
  catchError,
  switchMap,
  timer
} from 'rxjs';

import { NivelesService } from '../../services/niveles.service';
import { Router } from '@angular/router';
import { Nivel } from '../../models/nivel.interface';
import { ToastService } from '../../../../core/services/toast.service';

interface SolicitudNiveles {
  pagina: number;
  buscar: string;
  espera: number;
}

@Component({
  selector: 'app-lista-niveles',
  imports: [],
  templateUrl: './lista-niveles.html',
  styleUrl: './lista-niveles.scss',
})
export class ListaNiveles {
readonly Math = Math;
  private readonly toast = inject(ToastService);
  private readonly nivelesService = inject(NivelesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  // =========================
  // ESTADO DEL LISTADO
  // =========================

  readonly niveles = signal<Nivel[]>([]);

  readonly paginaActual = signal(1);

  readonly registrosPorPagina = signal(10);

  readonly totalBackend = signal(0);

  readonly cargando = signal(false);

  readonly terminoBuscar = signal('');

  private readonly solicitudesNiveles = new Subject<SolicitudNiveles>();

  // =========================
  // VALORES CALCULADOS
  // =========================

  readonly totalNiveles = computed(() => this.totalBackend());

  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalBackend() / this.registrosPorPagina())
  );

  readonly paginas = computed(() => {
    const total = this.totalPaginas();

    return Array.from(
      { length: total },
      (_, index) => index + 1
    );
  });

  // =========================
  // CONSTRUCTOR
  // =========================

  constructor() {

    this.solicitudesNiveles.pipe(

      switchMap(({ pagina, buscar, espera }) => {

        return timer(espera).pipe(

          switchMap(() =>
            this.nivelesService.getNivelesBuscar(
              pagina,
              this.registrosPorPagina(),
              buscar
            )
          ),

          catchError((error) => {

            console.error('Error al cargar niveles:', error);

            this.cargando.set(false);

            this.toast.error('No se pudieron cargar los niveles.');

            return EMPTY;
          })
        );
      }),

      takeUntilDestroyed(this.destroyRef)

    ).subscribe((respuesta) => {

      this.niveles.set(respuesta.Data.filas);

      this.totalBackend.set(respuesta.Data.total);

      this.paginaActual.set(
        respuesta.Data.total > 0
          ? Math.min(
              this.paginaActual(),
              Math.ceil(respuesta.Data.total / this.registrosPorPagina())
            )
          : 1
      );

      this.cargando.set(false);

    });

    this.cargarNiveles(1);
  }

  // =========================
  // CARGAR NIVELES
  // =========================

  cargarNiveles(
    pagina: number,
    espera = 0
  ): void {

    this.cargando.set(true);

    this.solicitudesNiveles.next({
      pagina,
      buscar: this.terminoBuscar().trim(),
      espera
    });
  }

  // =========================
  // BÚSQUEDA
  // =========================

  ejecutarBusqueda(termino: string): void {

    this.terminoBuscar.set(termino);

    // Cada búsqueda comienza desde la primera página.
    this.paginaActual.set(1);

    // Esperar 300 ms antes de consultar el backend.
    this.cargarNiveles(1, 300);
  }

  limpiarBusqueda(): void {

    this.terminoBuscar.set('');

    this.paginaActual.set(1);

    this.cargarNiveles(1);
  }

  // =========================
  // PAGINACIÓN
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

    this.cargarNiveles(pagina);
  }

  cambiarLimite(limite: number): void {

    this.registrosPorPagina.set(limite);

    this.paginaActual.set(1);

    this.cargarNiveles(1);
  }

  paginaAnterior(): void {
    this.irPagina(this.paginaActual() - 1);
  }

  paginaSiguiente(): void {
    this.irPagina(this.paginaActual() + 1);
  }

  // =========================
  // NAVEGACIÓN
  // =========================

  crearSala(): void {
    this.router.navigate(['/dashboard/salas/crear']);
  }

  editarNivel(
    id: string,
    numero_nivel: number,
    nombre_nivel: string,
    filas: number,
    columnas: number,
    id_sala: string,
    nombre_sala: string
  ): void {

    this.router.navigate([
      '/dashboard/niveles/editar',
      id,
      numero_nivel,
      nombre_nivel,
      filas,
      columnas,
      id_sala,
      nombre_sala
    ]);
  }

  // =========================
  // ELIMINAR NIVEL
  // =========================

  readonly nivelEliminarId = signal<string | null>(null);

  seleccionarSalaEliminar(id: string): void {
    this.nivelEliminarId.set(id);
  }

  confirmarEliminacion(): void {

    const id = this.nivelEliminarId();

    if (!id) return;

    this.nivelesService.eliminarNivel(id).subscribe({

      next: () => {

        this.toast.exito('Nivel eliminado correctamente.');

        this.cerrarModal('modalEliminar');

        this.nivelEliminarId.set(null);

        // Recargar desde la primera página para actualizar
        // correctamente el total después de eliminar.
        this.paginaActual.set(1);

        this.cargarNiveles(1);
      },

      error: (err) => {

        console.error('Error al eliminar el nivel:', err);

        this.toast.error(
          'Error al eliminar el nivel o ya tiene butacas asignadas.'
        );
      }
    });
  }

  // =========================
  // CERRAR MODAL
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
