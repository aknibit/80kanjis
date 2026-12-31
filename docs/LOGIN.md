# Cuenta opcional con Google

El estudio sigue siendo público. La vista `?view=account` ofrece alta y acceso con Google, perfil de solo lectura y salida. El primer acceso crea el usuario federado en Cognito. No hay contraseñas propias, edición del perfil ni sincronización del estudio.

## Configuración pública

Solo estos cinco campos de `src/auth/public-config.json` entran en el build: indicador de activación, URL de la web, issuer, dominio Cognito y Client ID de Cognito. El Client ID de Google pertenece a la configuración del proveedor en el backend; no es el Client ID del navegador.

| Dato | Valor público |
| --- | --- |
| Web y salida | `https://aknibit.github.io/80kanjis/` |
| Callback de la web | `https://aknibit.github.io/80kanjis/auth-callback.html` |
| Issuer | `https://cognito-idp.us-east-1.amazonaws.com/us-east-1_zEgLNfC7l` |
| Dominio Cognito | `https://sb-41cb644dcac68b04d033-621714668655-pool.auth.us-east-1.amazoncognito.com` |
| Client ID de Cognito | `6b9isgtpmi6t1ompcg2mq24ne7` |
| Client ID de Google | `12256427209-k6sbp7dr69qclatceh0a4dlfh778vavl.apps.googleusercontent.com` |
| Redirect autorizado en Google | `https://sb-41cb644dcac68b04d033-621714668655-pool.auth.us-east-1.amazoncognito.com/oauth2/idpresponse` |

No añadir variables `VITE_*` secretas, exportar el catálogo de entorno ni instalar el SDK privado del control plane en la web. GitHub Pages sirve todos los archivos del build públicamente.

## Condiciones para activar

Todos los cambios de Cognito se gestionan declarativamente en Simpleback. No cambiar AWS por fuera: el siguiente despliegue podría sobrescribirlos.

1. Reutilizar el pool existente y conservar sus usuarios. Revisar la vista previa de CloudFormation completa: no debe reemplazar ni eliminar el pool. La validación inicial del catálogo no demuestra esa conservación.
2. Configurar en Google una aplicación OAuth web con audiencia externa. Publicarla para las cuentas permitidas; mientras Google esté en modo de pruebas solo podrán entrar sus usuarios de prueba. Registrar el redirect de Google de la tabla.
3. Guardar el secreto exclusivamente en el campo de solo escritura de Simpleback y comprobar su indicador de configuración. No adjuntar capturas con su valor. Si cambia el borrador después de la vista previa, volver a validar y generar otra.
4. Habilitar Google en el cliente de Cognito y mapear `email`, `email_verified`, `name` y `picture`. Sin contraseñas propias ni vinculación automática por correo.
5. Cliente de navegador público, sin client secret: solo Authorization Code con PKCE S256 y scopes `openid email profile`. Callback y salida de producción exactamente como en la tabla. Para desarrollo, registrar además las dos URLs HTTPS de loopback descritas abajo; retirar los callbacks antiguos que no se utilicen.
6. ID y access tokens de 15 minutos; refresh token de 7 días; revocación activada y rotación con 10 segundos de gracia. No habilitar `REFRESH_TOKEN_AUTH` con rotación.
7. Verificar el aislamiento de las APIs existentes antes de abrir el alta a cualquier cuenta. La revisión del borrador detectó `/user/infoByEmail` y `/user/info`, con identificadores de usuario elegidos en la consulta y documentación que incluye `default_user`. Esto requiere revisar su autorización efectiva; no demuestra por sí solo una vulnerabilidad. Con dos usuarios ordinarios de prueba, comprobar que A no puede leer ni modificar B y que ninguna alta recibe `admin`. Revisar también las rutas de edición, notificaciones y pedidos. Esta UI no usa ninguna de ellas.
8. Revisar el impacto completo de la vista previa y obtener aprobación humana explícita para ese despliegue concreto. Desplegar el backend y verificar de nuevo pool, cliente, proveedor, URLs y política de tokens.
9. Solo entonces cambiar `enabled` a `true`, ejecutar todas las comprobaciones y publicar el frontend por el proceso habitual del repositorio. Validar en GitHub Pages con cuentas de prueba antes del alta pública.

**Dependencia de Simpleback:** la corrección local añade los campos declarativos `COGNITO_ADDITIONAL_CALLBACK_URLS` y `COGNITO_LOGOUT_URLS` y aplica el callback principal guardado. Para que lleguen a AWS, se necesita actualizar el control plane, publicar/seleccionar un runtime que incluya el cambio y desplegar el workspace mediante vista previa y aprobación. Esta entrega no ha desplegado esos cambios. Siguen pendientes los mapeos completos, duración de cada tipo de token, rotación/gracia, restricciones de registro y aislamiento de las APIs. Los ajustes generales de sesión del backend no sustituyen esos parámetros de Cognito.

Referencias: [cliente público y OAuth](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-client-apps.html), [PKCE](https://docs.aws.amazon.com/cognito/latest/developerguide/using-pkce-in-authorization-code.html), [rotación y vigencia original del refresh token](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-the-refresh-token.html), [salida de Cognito](https://docs.aws.amazon.com/cognito/latest/developerguide/logout-endpoint.html).

## Desarrollo local con HTTPS

`npm run dev` sirve únicamente en `https://127.0.0.1:5173/`, con puerto fijo: si está ocupado, falla en lugar de cambiar silenciosamente el destino OAuth. Genera automáticamente un certificado autofirmado para `127.0.0.1` y `localhost` usando OpenSSL y lo reutiliza hasta que esté próximo a caducar. El certificado (`.local-https/cert.pem`) y su clave (`.local-https/key.pem`, permisos `0600`) están ignorados por Git, fuera de `public/` y bloqueados por el servidor. No compartir ni subir la clave.

Puedes generar el certificado antes de arrancar con `npm run dev:cert`. Al ser autofirmado, hay que confiar explícitamente en **tu propio** certificado local desde el navegador o el llavero. En macOS, abre `.local-https/cert.pem` con Acceso a Llaveros, impórtalo al llavero de inicio de sesión y ajusta la confianza SSL de ese certificado; el sistema puede pedir confirmación. No importes `key.pem` ni desactives la validación TLS general. Esta configuración no modifica automáticamente el almacén de confianza del sistema. Si prefieres un certificado de una CA de desarrollo ya confiable, puedes proporcionar tu propio par con esos nombres y SAN para ambas direcciones.

El login local es un opt-in independiente del indicador de producción:

```sh
LOCAL_LOGIN_ENABLED=true npm run dev
```

También puedes guardar únicamente `LOCAL_LOGIN_ENABLED=true` en `.env.local` (ignorado por Git). Es un booleano público de desarrollo, no un lugar para secretos de Google, AWS o Simpleback. Sin opt-in, el estudio funciona por HTTPS y el acceso sigue desactivado. El opt-in no afecta a `npm run build`, aunque esa variable esté presente al compilar: la configuración local se elimina del bundle. No hay que cambiar `public-config.json` ni aceptar HTTP en la validación de autenticación.

Con la versión corregida de Simpleback, configura el workspace así:

| Campo de Environment | Valor |
| --- | --- |
| `COGNITO_CALLBACK` | `https://aknibit.github.io/80kanjis/auth-callback.html` |
| `COGNITO_ADDITIONAL_CALLBACK_URLS` | `https://127.0.0.1:5173/auth-callback.html` |
| `COGNITO_LOGOUT_URLS` | `https://aknibit.github.io/80kanjis/` y `https://127.0.0.1:5173/`, una por línea o separadas por coma |

Las URLs completas de Cognito son independientes de CORS. El redirect en Google sigue siendo el `/oauth2/idpresponse` del dominio Cognito; no se añade el callback local a Google. La sesión de desarrollo pertenece al origen HTTPS local, separado de GitHub Pages, y «Volver al estudio» solo acepta destinos de ese mismo origen y entrada.

Antes de probar con una cuenta real, completar los requisitos de identidad del apartado anterior. En particular, el ID token debe durar 15 minutos: cambiar solo los callbacks no corrige el valor de ocho horas detectado en el borrador. Esta corrección no acredita el aislamiento de las APIs ni habilita el alta pública.

La prueba de navegador activa el opt-in local y comprueba la petición real de PKCE, pero la intercepta antes de contactar Cognito/Google. El permiso de certificados autofirmados solo se aplica al navegador de pruebas; la prueba TLS de Node verifica el certificado sin desactivar su validación.

## Flujo y almacenamiento

`oidc-client-ts` 3.5.0 se importa dinámicamente. El estudio anónimo no descarga el protocolo ni hace peticiones de autenticación. La sesión se restaura sin bloquear el estudio. `jose` verifica la firma RS256 del ID token contra las claves públicas del pool, además del issuer, audiencia, caducidad y uso; OIDC comprueba estado, nonce y PKCE. La vista solo recibe nombre, correo, foto validada e identificador, nunca tokens.

`auth-callback.html` es una segunda entrada estática de Vite, compatible con Pages sin rewrites. Elimina código, estado y fragmento de la dirección antes de importar el protocolo o hacer peticiones. El retorno solo permite la página de estudio del mismo origen y proyecto, con sus parámetros conocidos.

| Almacén | Clave o prefijo | Contenido |
| --- | --- | --- |
| `localStorage` | `80kanjis.auth.session` | Sesión OIDC con tokens y generación |
| `localStorage` | `80kanjis.auth.epoch` | Marca no secreta contra escrituras posteriores al logout |
| `sessionStorage` | `80kanjis.auth.tx.` | Estado, nonce, verificador PKCE y retorno; máximo 10 minutos |

Las preferencias conservan sus cuatro claves (`80kanjis-theme`, `80kanjis-difficulty`, `80kanjis-flashcards` y `80kanjis-help`). Ninguna salida borra todo el almacenamiento del origen. La marca de invalidación puede permanecer después de salir. Las transacciones se consumen al completar el callback o se limpian al detectar su caducidad; no se reutilizan.

Las renovaciones y el logout se serializan entre pestañas mediante Web Locks. Se vuelve a leer la última sesión dentro del bloqueo, para usar el refresh token rotado más reciente. Se requiere un navegador actualizado con Web Locks y contexto seguro. Los errores temporales de red conservan la sesión renovable; la caducidad, revocación o una identidad inválida la eliminan. `auth_time` verificado fija el máximo absoluto de siete días, sin prórroga al renovar.

Salir intenta revocar el refresh token más reciente, invalida las otras pestañas y navega por `/logout` de Cognito. Incluso si falla la revocación por red, elimina la sesión local; no garantiza revocación remota durante una caída. La sesión general de Google permanece abierta.

## Límites de seguridad

El usuario aceptó guardar tokens en `localStorage`. Cualquier JavaScript del mismo origen puede leerlos, incluido otro proyecto bajo `aknibit.github.io`. El prefijo organiza las claves, no las aísla. La firma de los tokens no protege contra un script que ya controla el origen; no equivale a cookies HttpOnly.

La CSP del build permite scripts, fuentes y CSS propios, el hash exacto del script mínimo de tema, conexión al pool y dominio Cognito y fotos HTTPS de `googleusercontent.com`. Prohíbe scripts inline arbitrarios, eval, marcos, objetos y formularios salientes. La política de referrer es `no-referrer`. En Pages se entrega como meta CSP; `frame-ancestors` requeriría una cabecera HTTP y no se simula con una meta.

El perfil se pinta con `textContent` y nodos DOM. Las fotos solo permiten hosts de Google y tienen alternativa por iniciales. No registrar tokens, códigos, respuestas OAuth ni perfiles en consola o analítica. Los mensajes de error son fijos y no reproducen detalles del proveedor.

`check:build` audita los accesos nativos al almacenamiento del código propio, los cinco campos públicos, la CSP, los preloads y la ausencia de patrones de credenciales/control plane. Los adaptadores OIDC restringen las claves realmente escritas; las pruebas cubren esa restricción. Un escáner de patrones no sustituye la revisión de cambios y dependencias.

## Verificación

```sh
npm run check:content
npm test
npm run build
npm run check:build
npm run test:e2e
```

Las pruebas de navegador usan el Chromium y el WebKit de Playwright, este también como iPhone (`npx playwright install chromium webkit`), con servidores locales de producción en `/80kanjis/` y de desarrollo, los dos por HTTPS: Safari aplica `upgrade-insecure-requests` también a `127.0.0.1`. El puerto 5173 tiene que estar libre. Guardan capturas en `test-results/` (ignorado por Git). Las pruebas de perfil cargan el módulo fuente de Vite; no hay accesos de prueba en producción.

La batería automática cubre PKCE real con respuestas simuladas, nonce, firma criptográfica, callback repetido/inválido, sesión persistida, límite absoluto, renovación concurrente, revocación, logout y escrituras tardías, almacenamiento denegado, fallos de red, perfil hostil/incompleto, imagen fallida, teclado/semántica ARIA, preferencias y CSP. Se revisan ambos temas y anchos táctiles de 320, 375, 390, 430, 768 y 1000 px.

Queda por ejecutar con el backend configurado y un frontend publicado de prueba: alta nueva real, acceso recurrente, cancelación de Google, reapertura del navegador, renovación real con rotación, revocación remota, logout simultáneo y pruebas permitidas/denegadas con dos usuarios. No enviar tokens al chat para hacerlas. La semántica ARIA automatizada no reemplaza una revisión manual con lector de pantalla.

## Coste de carga

Comparación local del build con el commit actual, conservando el cambio de audio que ya existía: JS inicial de aproximadamente 25,5 a 30,5 KB gzip (suma de sus módulos); CSS de 11,7 a 12,3 KB gzip. La diferencia inicial incorpora navegación y vista de cuenta, política pública y el adaptador de almacenamiento. OIDC y la verificación criptográfica suman aproximadamente 26,4 KB gzip diferidos y solo se descargan al usar una cuenta habilitada o restaurar su sesión. Fuentes, datos y audio permanecen iguales. Estos valores se comparan con el build actual del repositorio, no con la referencia histórica de noviembre.
