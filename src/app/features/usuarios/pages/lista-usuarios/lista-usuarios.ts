import { Component, effect, signal, inject, computed } from '@angular/core';
import { UsuariosService } from '../../services/usuarios.service';
import { Usuario } from '../../models/usuario.interface';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { PersonasService } from '../../../personas/services/personas.service';
import { Persona } from '../../../personas/models/persona.interface';
import { ReenviarCorreoActivacionRequest } from '../../models/usuario.request.interface';
import { ToastService } from '../../../../core/services/toast.service';
import { Subject, timer, EMPTY } from 'rxjs';
import { switchMap, tap, catchError, finalize } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  imports: [],
  selector: 'app-lista-usuarios',
  styleUrl: './lista-usuarios.scss',
  templateUrl: './lista-usuarios.html',
})
export class ListaUsuarios {
  /** inyectar toas para notificaiones */
   private toast = inject(ToastService);
 
  
// ============================================
// PAGINACIÓN Y BÚSQUEDA GLOBAL
// ============================================

private readonly personasService = inject(PersonasService);
private readonly router = inject(Router);
private readonly usuariosService = inject(UsuariosService);

// Registros de la página actual
readonly personas = signal<Persona[]>([]);

// Paginación
readonly paginaActual = signal(1);
readonly registrosPorPagina = signal(10);
readonly totalBackend = signal(0);

// Estado de carga
readonly cargando = signal(false);

// Término de búsqueda
readonly terminoBuscar = signal('');

// Lista que se muestra en la tabla
readonly listPersonas = computed(() => this.personas());

// Total real de usuarios encontrados en el backend
readonly totalPersonas = computed(() => this.totalBackend());

// Cantidad total de páginas
readonly totalPaginas = computed(() =>
  Math.ceil(this.totalBackend() / this.registrosPorPagina())
);

// Primer registro mostrado
readonly registroInicial = computed(() => {
  if (this.totalBackend() === 0) return 0;

  return (
    (this.paginaActual() - 1) * this.registrosPorPagina() + 1
  );
});

// Último registro mostrado
readonly registroFinal = computed(() =>
  Math.min(
    this.paginaActual() * this.registrosPorPagina(),
    this.totalBackend()
  )
);

// Números de páginas visibles
readonly paginasVisibles = computed(() => {
  const total = this.totalPaginas();
  const actual = this.paginaActual();

  if (total === 0) return [];

  const cantidad = Math.min(5, total);

  const inicio = Math.max(
    1,
    Math.min(actual - 2, total - cantidad + 1)
  );

  return Array.from(
    { length: cantidad },
    (_, index) => inicio + index
  );
});

// Solicitudes de carga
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
          // Reemplazar los registros por los de la página actual
          this.personas.set(respuesta.Data.filas);

          // Actualizar el total real
          this.totalBackend.set(respuesta.Data.total);

          // Actualizar página actual
          this.paginaActual.set(pagina);
        }),

        catchError(error => {
          console.error('Error al cargar usuarios:', error);
          this.toast.error('No se pudieron cargar los usuarios.');
          return EMPTY;
        }),

        finalize(() => {
          this.cargando.set(false);
        })
      );
    }),

    takeUntilDestroyed()
  ).subscribe();

  // Cargar primera página
  this.cargarPersonas(1);
}

// ============================================
// CARGAR REGISTROS
// ============================================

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

// ============================================
// BÚSQUEDA GLOBAL
// ============================================

ejecutarBusqueda(termino: string): void {
  this.terminoBuscar.set(termino);
  this.cargarPersonas(1, true);
}

// ============================================
// NAVEGACIÓN DE PÁGINAS
// ============================================

paginaAnterior(): void {
  if (this.paginaActual() > 1 && !this.cargando()) {
    this.cargarPersonas(this.paginaActual() - 1);
  }
}

paginaSiguiente(): void {
  if (
    this.paginaActual() < this.totalPaginas() &&
    !this.cargando()
  ) {
    this.cargarPersonas(this.paginaActual() + 1);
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

cambiarTamanoPagina(limite: number): void {
  this.registrosPorPagina.set(limite);
  this.cargarPersonas(1);
}
    
  
    // =========================
    // NAVEGACIÓN Y ELIMINACIÓN —  
    // =========================
  
    crearPersona(): void {
      this.router.navigate(['/dashboard/personas/crear']);
    }
  
    editarPersona(id: string): void {
      this.router.navigate(['/dashboard/personas/editar', id]);
    }
    
    // activar usuario
    activarUsuario(usuario: string): void {
      this.router.navigate(['/dashboard/usuarios/activar', usuario]);
    }


    // Reenviar correo de Activación
      readonly reenviarCorreoId = signal<string | null>(null);
      readonly reenviarCorreoUsuario = signal<string | null>(null);

      seleccionarReenviarCorreo(id: string, usuario:string): void {
        this.reenviarCorreoId.set(id);
        this.reenviarCorreoUsuario.set(usuario);
      }
    
      confirmarReenviarCorreo(): void {
        const usuario_id = this.reenviarCorreoId();
        const usuario = this.reenviarCorreoUsuario();
        // Validar antes de construir el objeto
        if (!usuario_id || !usuario) return;

        const datos: ReenviarCorreoActivacionRequest = {
              nombre_usuario: usuario,
              url_foto:''
            };

        
        if (!usuario_id) return;
    
        this.usuariosService.reenviarCorreoActivar(usuario_id,datos).subscribe({
          next: () => {
            console.log('Se reenvio correo de activación');
            // notificaion toasd
            this.toast.exito('Se reenvio un codigo de activación al correo del usuario.');
            this.cerrarModal('modalRestaurar');
            
            // recarga desde el inicio para reflejar el borrado
            this.cargarPersonas(this.paginaActual());
            this.personaEliminarId.set(null);
          },
          error: (err) => {
            console.error('Error al reenviar Correo de activación:', err);
            // Extrae el mensaje del backend si existe, sino usa uno por defecto
            const msg = err?.error?.Errores.estado
                    || err?.error?.message 
                    || err?.message 
                    || 'Error al reenviar Correo de activación:';
            
            this.toast.error(msg);
          },
        });
      }

    // restaurar password
    // inyectar usuariosService
      // private readonly usuariosService=inject(UsuariosService)

      restaurarPassword(usuario_id: string): void {
        this.router.navigate(['/dashboard/usuarios/activar', usuario_id]);
      }

      /** rstarurar contraseña */
      readonly usuarioRestaurarId = signal<string | null>(null);
    
      seleccionarRestaurarPassword(id: string): void {
        this.usuarioRestaurarId.set(id);
      }
      // Señal para manejar la notificación inline (exito o error)
  
      readonly procesando = signal<boolean>(false);

      confirmarRestaurarPassword(): void {
        this.procesando.set(true);
        const id = this.usuarioRestaurarId();
        if (!id) return;
    
        this.usuariosService.restaurarPassword(id).subscribe({
          next: () => {
            console.log('Contraseña restaurada conrrrectamente');
            //  1. MOSTRAR TOAST DE ÉXITO
          this.toast.exito('Se ha enviado una contraseña temporal al correo del usuario.');
          this.cerrarModal('modalRestaurar');

            // recarga desde el inicio para reflejar el borrado
            this.cargarPersonas(this.paginaActual());
            this.personaEliminarId.set(null);
          },
          error: (err) => {
            console.error('Error al restaurar contraseña:', err);
            //  MOSTRAR TOAST DE ERROR
            // Extrae el mensaje del backend si existe, sino usa uno por defecto
            const msg = err?.error?.Errores.estado
                    || err?.error?.message 
                    || err?.message 
                    || 'No se pudo restaurar la contraseña. Intente nuevamente.';
            
            this.toast.error(msg);
          },
        });
      }


    // subir foto de perfil
    subirFoto(usuario: string): void {
      this.router.navigate(['/dashboard/usuarios/foto-usuario']);
    }
  
    /** Eliminar persona */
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
          // recarga desde el inicio para reflejar el borrado
          this.cargarPersonas(this.paginaActual());
          this.personaEliminarId.set(null);
        },
        error: (error) => {
          console.error('Error al eliminar la persona:', error);
        },
      });
    }

    /** ejemlo eliminar  */
    eliminarUsuario(): void {
      // ...
      this.toast.warning('El usuario ha sido eliminado.');
    }
  
  /** Cierra el modal de Bootstrap 4 de forma segura */
  cerrarModal(idModal: string): void {
    const modal = document.getElementById(idModal);
    if (!modal) return;

    // 1. Remover clases y atributos que mantienen el modal abierto en Bootstrap 4
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    modal.style.display = 'none';

    // 2. Limpiar el fondo oscuro (backdrop) si se quedó "pegado"
    const backdrops = document.querySelectorAll('.modal-backdrop');
    backdrops.forEach(backdrop => backdrop.remove());

    // 3. Restaurar el scroll normal del cuerpo de la página
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
  }

 

}
