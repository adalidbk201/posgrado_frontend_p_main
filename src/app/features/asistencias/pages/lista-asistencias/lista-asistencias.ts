import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { ColacionesService } from '../../../colaciones/services/colaciones.service';
import { Colacion } from '../../../colaciones/models/colacion.interface';
import { Observable } from 'rxjs';
import { rxResource } from '@angular/core/rxjs-interop';
import { AsistenciasService } from '../../services/asistencias.service';
import type { Asistencia } from '../../models/asistencia.interface';
import { Router } from '@angular/router';

import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  imports: [],
  selector: 'app-lista-asistencias',
  styleUrl: './lista-asistencias.scss',
  templateUrl: './lista-asistencias.html',
})
export class ListaAsistencias {
   // inyectar asistenciasService
  private readonly asistenciasService = inject(AsistenciasService);

  // inyectar Roter para navegacion entre paginas
  private readonly router = inject(Router);

  // =========================
  // Cargar y filtrar
  // =========================

  // =========================
  // ASISTENCIAS Y PAGINACIÓN
  // =========================

  // Registros de la página actual.
  readonly asistencias = signal<Asistencia[]>([]);

  // Se conserva este computed para no modificar el HTML existente.
  readonly listAsistencias = computed(() => this.asistencias());

  // Paginación.
  readonly paginaActual = signal(1);
  readonly registrosPorPagina = signal(10);
  readonly totalAsistencias = signal(0);

  // Estados.
  readonly cargando = signal(false);
  readonly terminoBuscar = signal('');

  // Control de solicitudes.
  private readonly destroyRef = inject(DestroyRef);
  private readonly busquedaSubject = new Subject<string>();
  private solicitudActual = 0;

  // Total de páginas.
  readonly totalPaginas = computed(() =>
    Math.ceil(this.totalAsistencias() / this.registrosPorPagina())
  );

  // Primer registro mostrado.
  readonly registroInicial = computed(() => {
    if (this.totalAsistencias() === 0) return 0;

    return (
      (this.paginaActual() - 1) * this.registrosPorPagina() + 1
    );
  });

  // Último registro mostrado.
  readonly registroFinal = computed(() =>
    Math.min(
      this.paginaActual() * this.registrosPorPagina(),
      this.totalAsistencias()
    )
  );
  
 

   


  constructor() {
    this.inicializarBusqueda();
    this.cargarColaciones();
  }

    private inicializarBusqueda(): void {
    this.busquedaSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(termino => {

      this.terminoBuscar.set(termino.trim());
      this.paginaActual.set(1);

      if (this.colacionSeleccionada()) {
        this.cargarAsistencias(1);
      }
    });
  }

  ejecutarBusqueda(termino: string): void {
    this.busquedaSubject.next(termino);
  }

  private cargarAsistencias(pagina: number): void {

  const idColacion = this.colacionSeleccionada();

  if (!idColacion) {
    this.asistencias.set([]);
    this.totalAsistencias.set(0);
    return;
  }

  const solicitud = ++this.solicitudActual;

  this.cargando.set(true);

  this.asistenciasService.getAsistenciasBuscar(
    pagina,
    this.registrosPorPagina(),
    this.terminoBuscar(),
    idColacion
  ).subscribe({

    next: respuesta => {

      // Ignorar respuestas de solicitudes anteriores.
      if (solicitud !== this.solicitudActual) return;

      this.asistencias.set(respuesta.Data.filas);

      this.totalAsistencias.set(respuesta.Data.total);

      this.paginaActual.set(pagina);

      this.cargando.set(false);
    },

    error: error => {

      if (solicitud !== this.solicitudActual) return;

      console.error('Error al cargar las asistencias:', error);

      this.asistencias.set([]);
      this.totalAsistencias.set(0);

      this.cargando.set(false);
    }
  });
}


  cargarMasAsistencias(): void {
    this.cargarAsistencias(this.paginaActual() + 1);
  }

  /** COLACIONES */
  private readonly colacionesService = inject(ColacionesService);

  // COLACIONES
  readonly colaciones = signal<Colacion[]>([]);
  readonly colacionSeleccionada = signal<string>('');

  private cargarColaciones(): void {
    this.colacionesService.getColaciones(1, 100).subscribe({
      next: respuesta => {
        this.colaciones.set(respuesta.Data.filas);
      },
      error: error => {
        console.error('Error al cargar las colaciones:', error);
      },
    });
  }

  // CAMBIAR COLACIÓN
  alCambiarColacion(id: string): void {

    this.colacionSeleccionada.set(id);

    this.paginaActual.set(1);

    // Invalidar solicitudes anteriores.
    this.solicitudActual++;

    if (!id) {
      this.asistencias.set([]);
      this.totalAsistencias.set(0);
      this.cargando.set(false);
      return;
    }

    this.cargarAsistencias(1);
  }
  // Metodos de paginacion
    cambiarPagina(pagina: number): void {

      if (
        pagina < 1 ||
        pagina > this.totalPaginas() ||
        this.cargando()
      ) {
        return;
      }

      this.cargarAsistencias(pagina);
    }

    paginaAnterior(): void {
      this.cambiarPagina(this.paginaActual() - 1);
    }

    paginaSiguiente(): void {
      this.cambiarPagina(this.paginaActual() + 1);
    }

  getInitials(nombre: string, primerApellido: string, segundoApellido: string): string {
    const iniciales = [
      nombre.charAt(0),
      primerApellido.charAt(0),
      segundoApellido.charAt(0)
    ].join('');

    return iniciales.toUpperCase();
  }
  // Método para asignar clase CSS según el tipo de asistencia
  // getAsistenciaClass(asistencia: string): string {
  //   const asistenciaMap: { [key: string]: string } = {
  //     'ADMINISTRADOR': 'admin',
  //     'ESTUDIANTE': 'estudiante',
  //   };
  //   return asistenciaMap[asistencia?.toUpperCase()] || 'default';
  // }

  

  // =========================
  // NAVEGACIÓN Y ELIMINACIÓN —  
  // =========================

  crearAsistencia(): void {
    this.router.navigate(['/dashboard/asistencias/crear']);
  }

  editarAsistencia(id: string,nombre: string): void {
    this.router.navigate(['/dashboard/asistencias/editar', id, nombre]);
  }


  /** Eliminar asistencia */
  // readonly asistenciaEliminarId = signal<string | null>(null);

  // seleccionarAsistenciaEliminar(id: string): void {
  //   this.asistenciaEliminarId.set(id);
  // }

  // confirmarEliminacion(): void {
  //   const id = this.asistenciaEliminarId();
  //   if (!id) return;

  //   this.asistenciasService.eliminarAsistencia(id).subscribe({
  //     next: () => {
  //       console.log('Asistencia eliminada correctamente');
  //       // recarga desde el inicio para reflejar el borrado
  //       this.asistencias.set([]);
  //       this.paginaActual.set(0);
  //       this.cargarAsistencias(1);
  //       this.asistenciaEliminarId.set(null);
  //     },
  //     error: (error) => {
  //       console.error('Error al eliminar la asistencia:', error);
  //     },
  //   });
  // }

}

