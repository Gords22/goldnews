# Llave de firma privada (una sola vez)

## 1. Crear la llave (en tu laptop, con JDK 17 instalado)
    keytool -genkeypair -v -keystore goldnews.keystore -alias goldnews -keyalg RSA -keysize 2048 -validity 10000

Te pedirá una contraseña (anótala) y algunos datos (pueden ser cualquiera).

## 2. Convertirla a texto (base64)
- Windows (PowerShell):  [Convert]::ToBase64String([IO.File]::ReadAllBytes("goldnews.keystore")) | Set-Clipboard
- Mac / Linux:           base64 -w0 goldnews.keystore

## 3. Guardar 3 secretos en GitHub
Repositorio -> Settings -> Secrets and variables -> Actions -> New repository secret

| Nombre             | Valor                                  |
|--------------------|----------------------------------------|
| KEYSTORE_BASE64    | el texto base64 del paso 2             |
| KEYSTORE_PASSWORD  | la contraseña que elegiste             |
| KEY_ALIAS          | goldnews                               |

## 4. Respaldo
Guarda goldnews.keystore y la contraseña en un lugar seguro (nube privada, USB).
Si los pierdes, no podrás publicar actualizaciones sobre la app instalada.
NUNCA subas el .keystore al repositorio (el .gitignore ya lo bloquea).

## 5. Compilar
Actions -> Build APK -> Run workflow. Los amigos deben desinstalar la versión anterior una sola vez (cambia la firma).
