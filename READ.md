# AetherVault — Almacenamiento Personal de Archivos y Galería Visual de Alta Escala

Plataforma web de almacenamiento en la nube personal diseñada para guardar **todo tipo de archivos** (fotografías en alta resolución, videos, documentos, comprimidos ZIP/RAR, audio y binarios) organizados en carpetas anidadas, con un **motor de visualización visual integrado dentro de cada carpeta** optimizado para explorar, previsualizar y gestionar **más de 20,000 archivos en un mismo directorio** sin degradación de rendimiento.

---

## 1. Arquitectura y Stack Tecnológico Avanzado

Este proyecto evita stacks genéricos y utiliza herramientas modernas orientadas a alto rendimiento, procesamiento multimedia y virtualización de interfaz:

### Frontend (`/apps/web`)
* **Core:** React 19 + TypeScript + Vite
* **Enrutamiento y Estado Asíncrono:** **TanStack Router** (rutas tipadas con estado en URL para carpetas y vista previa) + **TanStack Query** (caché inteligente y paginación infinita por cursor).
* **Virtualización de Alto Rendimiento:** **TanStack Virtual (`@tanstack/react-virtual`)** para renderizar únicamente los elementos visibles en pantalla (permitiendo carpetas con +20,000 fotos a 60 FPS constantes).
* **Estilos y Animación:** Tailwind CSS v4 + **Arquitectura CSS Custom Properties & CSS Modules** (para efectos avanzados de vidrio esmerilado, grano cinematográfico, transiciones fluidas y layouts responsivos sin aspecto genérico) + **Motion (`framer-motion`)**.

### Backend (`/apps/api`)
* **Framework:** **Hono** sobre Node.js + TypeScript (ligero, ultrarrápido y con validación estricta mediante **Zod**).
* **Base de Datos y ORM:** **PostgreSQL 16** + **Drizzle ORM** (con índices compuestos y extensión `pg_trgm` para búsqueda instantánea entre decenas de miles de registros).
* **Autenticación:** **Better Auth** (registro e inicio de sesión tradicional con Email/Contraseña + **Google OAuth 2.0**, manejo de sesiones seguras mediante cookies `HttpOnly`).
* **Almacenamiento de Objetos:** **MinIO** (almacenamiento compatible con Amazon S3 ejecutado localmente vía Docker, con soporte para **Presigned URLs** y streaming HTTP con cabeceras `Range` para videos).
* **Pipeline Multimedia:**
  * **Sharp:** Generación automática en segundo plano de miniaturas ligeras en formato **WebP** (`400px` y `1200px`) y extracción de metadatos **EXIF** (cámara, lente, ISO, apertura, fecha de captura, dimensiones) al subir cada imagen, manteniendo intacto el archivo original.
  * **FFmpeg (`fluent-ffmpeg`):** Extracción automática de fotograma de portada (*poster*) y duración para archivos de video.

---

## 2. Estructura del Repositorio (Monorepo)

```text
Almacenamiento-de-fotos-proyecto/
├── docker-compose.yml          # PostgreSQL 16 + MinIO (S3 Storage)
├── .env.example                # Variables de entorno requeridas
├── README.md                   # Esta especificación arquitectónica
├── apps/
│   ├── api/                    # Backend en Hono + Drizzle + Better Auth
│   │   ├── src/
│   │   │   ├── db/             # Esquema Drizzle, migraciones y conexión PostgreSQL
│   │   │   ├── auth/           # Configuración de Better Auth (Local + Google OAuth)
│   │   │   ├── storage/        # Cliente S3/MinIO, Presigned URLs y streaming
│   │   │   ├── workers/        # Procesamiento de miniaturas (Sharp / FFmpeg) y EXIF
│   │   │   ├── routes/         # Endpoints: folders, files, upload, search, share
│   │   │   └── index.ts
│   │   └── package.json
│   └── web/                    # Frontend en React + TanStack + CSS Avanzado
│       ├── src/
│       │   ├── styles/         # tokens.css, animations.css, glassmorphism.css
│       │   ├── components/
│       │   │   ├── layout/     # Sidebar colapsable, Command Bar (Cmd+K), Breadcrumbs
│       │   │   ├── gallery/    # VirtualizedMasonryGrid, FileCard, FolderCard
│       │   │   ├── viewer/     # CinemaLightbox (Fotos, Video Range, PDF, Inspector ZIP)
│       │   │   └── uploader/   # Cola de subida concurrente masiva (soporte carpetas/miles de fotos)
│       │   ├── routes/         # Login, Register, Drive/Folder Explorer, Recents, Trash
│       │   └── main.tsx
│       └── package.json
└── package.json                # Workspaces raíz
3. Modelo de Datos (PostgreSQL + Drizzle ORM)
users: id, email, name, avatar_url, storage_used_bytes, storage_quota_bytes, created_at. (Complementado por tablas de sesión y cuentas OAuth de better-auth).

folders:

id (UUID), user_id (FK), parent_id (UUID nullable para carpetas raíz), name, color_accent, cover_file_id (opcional), item_count (contador cacheado), created_at, updated_at.

Índice único en (user_id, parent_id, name) para evitar duplicados en el mismo nivel.

files:

id (UUID), user_id (FK), folder_id (FK nullable), original_name, mime_type, category (image | video | audio | document | archive | other), size_bytes, storage_key (ruta en MinIO del archivo original intacto), thumb_sm_key (WebP 400px), thumb_md_key (WebP 1200px), width, height, duration_sec, exif_json (JSONB), is_starred, deleted_at (papelera lógica), created_at.

Índices críticos para +20,000 archivos: Índice compuesto en (user_id, folder_id, created_at DESC, id DESC) para paginación por cursor (Keyset Pagination) sin usar OFFSET.

4. Funcionalidades Clave y Flujos Técnicos
A. Autenticación Personal y Aislamiento de Espacio
Registro e inicio de sesión con Correo + Contraseña o con un clic mediante Google OAuth.

Cada usuario posee su propio espacio privado aislado en base de datos y su propio prefijo en el bucket de almacenamiento (users/{userId}/...). Ningún archivo es accesible sin validar la sesión del propietario.

B. Subida Masiva Concurrente (Preparada para Miles de Archivos)
Soporte para arrastrar y soltar archivos sueltos o carpetas completas desde el explorador del sistema operativo (webkitdirectory).

Cola de subida inteligente en Frontend: Sube en lotes concurrentes de 4 archivos simultáneos con barra de progreso global, velocidad en MB/s, pausa/reanudación y reintento automático ante fallos de red, evitando saturar la memoria RAM del navegador al subir 20,000 fotos.

Pipeline de ingestión en Backend: Guarda el archivo original sin alterar su calidad y genera inmediatamente su miniatura WebP (Sharp) o fotograma (FFmpeg) para que la galería cargue al instante.

C. Doble Modo de Exploración dentro de Cada Carpeta
Dentro de cualquier carpeta, el usuario puede alternar instantáneamente (sin recargar la página) entre:

Modo Galería Visual (Masonry / Cuadrícula Justificada): Muestra fotografías y videos en alta densidad visual usando miniaturas WebP cacheadas y virtualización DOM (@tanstack/react-virtual).

Modo Explorador Detallado (Tabla Técnica): Ideal cuando la carpeta mezcla documentos, ZIPs, ejecutables y fotos, mostrando tipo MIME, tamaño exacto, fecha y acciones rápidas.

Filtros instantáneos dentro de la carpeta: Todos, Fotos, Videos, Documentos, Comprimidos y ordenamiento por fecha de captura, fecha de subida, nombre o tamaño.

D. Visor Universal Integrado (Sin Descargar)
Al hacer clic en cualquier elemento dentro de una carpeta, se abre un visor inmersivo a pantalla completa:

Fotos (JPG, PNG, WEBP, AVIF, GIF, SVG): Zoom progresivo con rueda del ratón, arrastre (pan), navegación fluida con teclas ← / →, modo presentación automática y panel lateral colapsable con datos EXIF (resolución, cámara, peso, fecha).

Videos (MP4, WEBM, MOV): Reproductor personalizado con streaming por fragmentos (HTTP 206 Partial Content) para adelantar o retroceder al instante.

Documentos y Comprimidos (PDF, TXT, MD, JSON, ZIP): Visor integrado de PDF, resaltado de sintaxis para texto/código y previsualizador del árbol interno de archivos .zip (usando yauzl o jszip en backend para listar el contenido del ZIP sin obligar al usuario a descargarlo).

Cualquier otro archivo: Tarjeta de inspección técnica con hash, metadatos y descarga directa en un clic.

5. Dirección de Arte y Arquitectura CSS (Diseño No Genérico)
PROHIBIDO generar interfaces genéricas con fondos blancos planos, tarjetas estándar con bordes morados o plantillas por defecto. La interfaz debe seguir una estética "Editorial Darkroom & Archival Glass":

Paleta de Color y Tokens CSS (tokens.css):

Fondo base profundo de cuarto oscuro: --bg-void: #08090B

Superficies elevadas con sutil calidez: --bg-surface: #101216 y --bg-elevated: #171A21

Bordes arquitectónicos ultrafinos: --border-hairline: rgba(255, 255, 255, 0.08) y --border-active: rgba(229, 169, 60, 0.45)

Acento principal cálido tipo luz de laboratorio fotográfico: --accent-amber: #E5A93C (con degradado sutil dorado/cobre solo en acciones primarias) y texto principal --text-primary: #F2F4F8.

Tipografía Editorial:

Títulos de carpetas y encabezados principales: 'Instrument Serif' o 'Playfair Display' (Google Fonts) para dar carácter editorial.

Interfaz y controles: 'Plus Jakarta Sans'.

Metadatos técnicos (EXIF, tamaños en MB/GB, fechas, rutas): 'JetBrains Mono'.

Técnicas CSS Avanzadas Obligatorias:

Textura de grano cinematográfico sutil mediante pseudo-elemento fijo (pointer-events: none, opacidad 0.025) para eliminar la frialdad digital plana.

Glassmorfismo real en la barra superior flotante, el dock de acciones múltiples y el visor Lightbox: background: rgba(16, 18, 22, 0.72); backdrop-filter: blur(18px) saturate(160%);.

Micro-interacciones CSS puras: Escala suave (transform: scale(1.025) con cubic-bezier(0.22, 1, 0.36, 1)) al pasar el cursor sobre cada fotografía, revelando un gradiente inferior con el nombre del archivo, formato y botón rápido de descarga/selección.

Scrollbars personalizados minimalistas (6px de ancho, riel transparente y pulgar translúcido) y estados Skeleton Shimmer animados en CSS mientras cargan las miniaturas.

6. Plan de Construcción por Fases (Para Ejecución del Agente)
Fase 1 (Infraestructura y Base de Datos): Configurar el monorepo (apps/api y apps/web), docker-compose.yml (PostgreSQL + MinIO), variables .env.example, esquema Drizzle ORM y migraciones iniciales.

Fase 2 (Autenticación): Implementar Better Auth en apps/api (registro/login por correo y Google OAuth) y construir las pantallas de acceso en apps/web con la estética Editorial Darkroom.

Fase 3 (Motor de Almacenamiento y Pipeline Multimedia): Implementar endpoints de carpetas, subida concurrente de archivos, integración con MinIO S3, generación automática de miniaturas WebP con Sharp y streaming HTTP Range para videos.

Fase 4 (Galería Virtualizada y Visor Universal): Construir el explorador de carpetas con @tanstack/react-virtual (soporte fluido para +20,000 elementos), cambio entre vista Galería y vista Lista, y el CinemaLightbox con soporte para fotos, video, PDF e inspección de archivos ZIP.

Fase 5 (Operaciones Avanzadas): Búsqueda global instantánea, selección múltiple con barra flotante (mover de carpeta, eliminar a papelera, descargar selección empaquetada en ZIP en streaming) y verificación completa de compilación.