# DD-010 · Registro de paciente en el primer ingreso con Google, GitHub o Microsoft

**Estado:** Aceptada

## Contexto

El registro con contraseña crea en una sola petición el usuario con rol `patient` y su ficha en ms-clasificator, todo o nada (ADR-016). El primer ingreso por OAuth, en cambio, creaba un usuario sin rol ni ficha de paciente.

ms-security cambia el contrato del login OAuth (rama `feat/registro-oauth`):

- `POST /api/public/security/login/oauth/{google|github|microsoft}` responde `202` con `data: { registrationRequired: true, email, name }` cuando el correo no tiene cuenta, o la tiene sin contraseña y sin roles. Ese `202` no trae sesión ni token.
- `POST /api/public/security/register/oauth/{proveedor}` con `{ idToken, document, dob, sex }` crea el usuario y su ficha y responde `201` con la sesión. Errores: `400` con el motivo, `401` si el `idToken` venció (dura 1 hora), `503` si ms-clasificator no responde y `429` por el límite de nginx.

## Decisión

1. **El login detecta el 202.** `side-login` usa un solo método para los tres proveedores (`loginWithProvider`). Si `data.registrationRequired === true`, no guarda sesión ni muestra "Login exitoso": guarda `{ provider, idToken, email, name }` en `OAuthRegistrationService` y navega a `/auth/complete-registration`.
2. **El registro pendiente vive solo en memoria.** `OAuthRegistrationService` es un servicio con un campo privado. Nunca se usa `localStorage` ni `sessionStorage`, para no dejar el `idToken` guardado en el navegador. Al recargar o entrar por la URL no hay datos y la página vuelve al login. El usuario solo tiene que entrar otra vez con su proveedor.
3. **Página `/auth/complete-registration`** dentro de las rutas de autenticación, con `noAuthenticationGuard`. Saluda con el nombre y el correo del proveedor y pide documento, fecha de nacimiento y sexo. "Cancelar" borra los datos en memoria y vuelve al login. Como ms-security no crea nada hasta recibir este formulario, abandonarlo no deja usuarios a medias.
4. **Los campos de paciente se comparten.** El formulario de documento, fecha y sexo es el componente `app-patient-profile-fields`. Sus validaciones y su conversión al formato del backend están en `src/app/models/patient-profile.ts`. Los usan `side-register` y la página nueva. La página nueva usa también los estilos de `side-register`.
5. **La sesión de Firebase se cierra en cuanto se obtiene el `idToken`.** `OAuthService.getIdToken` llama a `signOut` de Firebase, haya salido bien o no. Firebase guarda por defecto su sesión en el navegador (IndexedDB) y la app no la usa: solo usa la sesión de ms-security. El `idToken` ya emitido sigue sirviendo para el login y el registro hasta que vence.
6. **Errores del registro OAuth:** `401` avisa y vuelve al login (borra los datos en memoria); `503` avisa "intenta más tarde" y deja reintentar; `400` y `429` muestran el `message` del backend y dejan corregir.

## Alternativas descartadas

- **Guardar el registro pendiente en `sessionStorage`** para sobrevivir a una recarga: deja el `idToken` en el navegador. Volver a entrar con el proveedor cuesta un clic.
- **Pedir los datos en una hoja inferior sobre el login:** el registro es una pantalla propia de autenticación, como `register` y `validate2FA`, y debe tener su propia ruta protegida por `noAuthenticationGuard`.
- **Copiar los campos de `side-register` en la página nueva:** las validaciones se separarían con el tiempo.

## Consecuencias

- Un usuario que abandona el formulario vuelve a ver la página la próxima vez que entra con su proveedor.
- Si el formulario se deja abierto más de una hora, el `idToken` vence y el envío pide volver a entrar.
- Cada ingreso con un proveedor abre su ventana; si el navegador conserva la sesión del proveedor (Google, GitHub o Microsoft), la ventana se cierra sola sin pedir la contraseña.
- Cualquier cambio en los datos de paciente del registro se hace una sola vez, en `patient-profile.ts` y en `app-patient-profile-fields`.
