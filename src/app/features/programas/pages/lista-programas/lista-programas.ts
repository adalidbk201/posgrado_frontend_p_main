
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Programa } from '../../models/programa.interface';
import { ProgramasService } from '../../services/programas.service';

@Component({
  imports: [],
  selector: 'app-lista-programas',
  styleUrl: './lista-programas.scss',
  templateUrl: './lista-programas.html',
})
export class ListaProgramas {

  // =========================
  // INYECCIONES
  // =========================

  private readonly programasService = inject(ProgramasService);
  private readonly router = inject(Router);

  // =========================
  // CLASES VISUALES
  // =========================

  getGradoClass(grado: string): string {
    const gradoUpper = grado?.toUpperCase() || '';

    if (gradoUpper.includes('POSDOCTORADO')) return 'posdoctorado';
    if (gradoUpper.includes('DOCTORADO')) return 'doctorado';

    if (
      gradoUpper.includes('MAESTRÍA') ||
      gradoUpper.includes('MAESTRIA')
    ) return 'maestria';

    if (
      gradoUpper.includes('ESPECIALIZACIÓN') ||
      gradoUpper.includes('ESPECIALIZACION')
    ) return 'especializacion';

    if (gradoUpper.includes('DIPLOMADO')) return 'diplomado';

    return 'default';
  }

  getMencionType(mencion: string): string {
    const mencionLower = mencion?.toLowerCase() || '';

    if (
      mencionLower.includes('general') ||
      mencionLower.includes('única') ||
      mencionLower.includes('unica')
    ) return 'general';

    if (
      mencionLower.includes('tecnología') ||
      mencionLower.includes('digital') ||
      mencionLower.includes('inteligencia') ||
      mencionLower.includes('machine learning') ||
      mencionLower.includes('data science') ||
      mencionLower.includes('web') ||
      mencionLower.includes('neuromarketing') ||
      mencionLower.includes('analítica')
    ) return 'tech';

    if (
      mencionLower.includes('gestión') ||
      mencionLower.includes('administración') ||
      mencionLower.includes('logística') ||
      mencionLower.includes('negocios') ||
      mencionLower.includes('comercio') ||
      mencionLower.includes('aduanera')
    ) return 'business';

    if (
      mencionLower.includes('ingeniería') ||
      mencionLower.includes('sanitaria') ||
      mencionLower.includes('hídricos') ||
      mencionLower.includes('hidráulica') ||
      mencionLower.includes('agua')
    ) return 'engineering';

    if (
      mencionLower.includes('docencia') ||
      mencionLower.includes('educación') ||
      mencionLower.includes('curricular') ||
      mencionLower.includes('didáctica') ||
      mencionLower.includes('lecto')
    ) return 'education';

    if (
      mencionLower.includes('derecho') ||
      mencionLower.includes('legal') ||
      mencionLower.includes('constitucional') ||
      mencionLower.includes('procesal') ||
      mencionLower.includes('litigación') ||
      mencionLower.includes('civil') ||
      mencionLower.includes('laboral') ||
      mencionLower.includes('penal')
    ) return 'law';

    if (
      mencionLower.includes('marketing') ||
      mencionLower.includes('analítica web')
    ) return 'marketing';

    return 'default';
  }

 
  // =========================
  // PAGINACIÓN
  // =========================

  readonly programas = signal<Programa[]>([]);

  readonly paginaActual = signal(1);

  readonly registrosPorPagina = signal(10);

  // Total de resultados devueltos por Django
  readonly totalBackend = signal(0);

  readonly cargando = signal(false);

  // Texto del buscador
  readonly terminoBuscar = signal('');

  readonly totalPaginas = computed(() =>
    Math.ceil(
      this.totalBackend() / this.registrosPorPagina()
    )
  );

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

  readonly registroInicial = computed(() => {

    if (this.totalBackend() === 0) return 0;

    return (
      (this.paginaActual() - 1) *
      this.registrosPorPagina()
    ) + 1;
  });

  readonly registroFinal = computed(() =>
    Math.min(
      this.paginaActual() * this.registrosPorPagina(),
      this.totalBackend()
    )
  );

  // =========================
  // BÚSQUEDA GLOBAL
  // =========================

  // Django ya devuelve los resultados filtrados.
  // No necesitamos filtrar nuevamente en Angular.
  readonly listProgramas = computed(() =>
    this.programas()
  );

  readonly totalProgramas = computed(() =>
    this.totalBackend()
  );

  ejecutarBusqueda(termino: string): void {

    this.terminoBuscar.set(termino);

    // Cada búsqueda comienza desde la primera página
    this.cargarProgramas(1);
  }

  // =========================
  // CARGAR PROGRAMAS
  // =========================

  constructor() {
    this.cargarProgramas(1);
  }

  private cargarProgramas(pagina: number): void {

    if (this.cargando()) return;

    this.cargando.set(true);

    this.programasService
      .getProgramasBuscar(
        pagina,
        this.registrosPorPagina(),
        this.terminoBuscar()
      )
      .subscribe({

        next: (respuesta) => {

          // Reemplazar los registros anteriores
          this.programas.set(respuesta.Data.filas);

          // Total de resultados filtrados por Django
          this.totalBackend.set(respuesta.Data.total);

          this.paginaActual.set(pagina);

          this.cargando.set(false);
        },

        error: (error) => {

          console.error(
            'Error al cargar programas:',
            error
          );

          this.cargando.set(false);
        }

      });
  }

  // =========================
  // NAVEGACIÓN DE PÁGINAS
  // =========================

  paginaAnterior(): void {

    if (
      this.paginaActual() > 1 &&
      !this.cargando()
    ) {
      this.cargarProgramas(
        this.paginaActual() - 1
      );
    }
  }

  paginaSiguiente(): void {

    if (
      this.paginaActual() < this.totalPaginas() &&
      !this.cargando()
    ) {
      this.cargarProgramas(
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
      this.cargarProgramas(pagina);
    }
  }

  cambiarTamanoPagina(event: Event): void {

    const select = event.target as HTMLSelectElement;

    const nuevoTamano = Number(select.value);

    if (![10, 25, 50, 100].includes(nuevoTamano)) {
      return;
    }

    this.registrosPorPagina.set(nuevoTamano);

    this.cargarProgramas(1);
  }


  // =========================
  // NAVEGACIÓN Y ELIMINACIÓN
  // =========================

  crearPrograma(): void {
    this.router.navigate([
      '/dashboard/programas/crear'
    ]);
  }

  editarPrograma(id: string): void {
    this.router.navigate([
      '/dashboard/programas/editar',
      id
    ]);
  }

  readonly programaEliminarId = signal<string | null>(null);

  seleccionarProgramaEliminar(id: string): void {
    this.programaEliminarId.set(id);
  }

  confirmarEliminacion(): void {

    const id = this.programaEliminarId();

    if (!id || this.cargando()) return;

    this.programasService.eliminarPrograma(id).subscribe({

      next: () => {

        console.log('Programa eliminado correctamente');

        // Calcular cuántos registros quedarán
        const nuevoTotal = Math.max(
          0,
          this.totalBackend() - 1
        );

        // Calcular la última página válida
        const ultimaPagina = Math.max(
          1,
          Math.ceil(
            nuevoTotal / this.registrosPorPagina()
          )
        );

        // Si eliminamos el último registro de una página,
        // regresar a la página anterior
        const paginaDestino = Math.min(
          this.paginaActual(),
          ultimaPagina
        );

        // Limpiar el modal de eliminación
        this.programaEliminarId.set(null);

        // Actualizar tabla desde Django
        this.cargarProgramas(paginaDestino);

      },

      error: (error) => {

        console.error(
          'Error al eliminar el programa:',
          error
        );

      }

    });
  }

}
