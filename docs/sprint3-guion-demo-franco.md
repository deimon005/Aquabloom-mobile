# Guion de demostración móvil del Sprint 3

AQU-354. Duración estimada, 6 minutos. Preparar un APK con perfil, commit y
SHA-256 identificados, una cuenta de prueba y un borrador desechable. Antes
de compartir pantalla, confirmar qué entorno usa el APK y abrir su ficha
de Panguipulli.

- Con `preview`, buscar **Panguipulli** y abrir el resultado exacto **Lago
  Panguipulli**. El Gateway institucional registró cuatro estaciones para
  ese lago el 4 de diciembre. El resultado **EVAL - Lago Panguipulli**
  corresponde a una ficha distinta.
- Con `android-qa`, resolver el error 503 de arranque con **Reintentar** y
  abrir **Panguipulli (prueba QA)**. La ficha usa datos sintéticos y
  permite demostrar el estado sin estaciones y los permisos Android.

| Tiempo | Acción                                                                                   | Qué mostrar                                                                                                                                                 |
| ------ | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00   | Entrar desde Perfil con la cuenta de prueba.                                             | La sesión abre el flujo de observaciones del lago elegido. Ocultar correo y contraseña.                                                                     |
| 1:00   | Abrir Panguipulli, su ficha y el mapa.                                                   | Mostrar el nombre y el polígono. En preview mostrar las estaciones disponibles. En QA mostrar el estado vacío de estaciones.                                |
| 2:00   | Abrir Observaciones. Completar fecha y nota sintéticas. Denegar primero la cámara.       | Mostrar que la edición sigue intacta, leer el aviso y reintentar. Usar la escena virtual para la foto y una posición de prueba para GPS si se usa emulador. |
| 3:30   | Desconectar la red después de abrir el formulario. Guardar y volver a abrir el borrador. | Confirmar fecha, nota y estado «Guardado local · Pendiente de envío». Mostrar el retorno de conexión y el estado local del registro.                        |
| 5:00   | Abrir las estimaciones y elegir «Abrir demostración local».                              | Leer la etiqueta «Datos sintéticos», la unidad, la fecha UTC y la procedencia. Abrir el estado de un trabajo de ejemplo y señalar el aviso experimental.    |

Durante la presentación, indicar si el catálogo viene del Gateway
institucional o de QA. Identificar las capturas del emulador como
simuladas y la consulta científica local como un ejemplo sintético. Una
estimación de clorofila-a por sí sola es insuficiente para evaluar
toxicidad o potabilidad.

Si el catálogo real falla, mostrar el error y el reintento desde el
preview. Continuar con el APK de QA preparado para conservar el recorrido
de permisos, TalkBack y SQLite. Los recorridos web automatizados cubren
la ficha, el borrador en almacenamiento de sesión y la consulta científica
con datos de prueba.

Para guiar el montaje y recuperar un borrador, usar la
[guía de instalación y recuperación](./sprint3-guia-android-franco.md).
