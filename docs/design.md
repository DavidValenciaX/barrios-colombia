# Dirección de diseño

## Concepto

Una herramienta de consulta territorial: el mapa ocupa el espacio principal y la búsqueda siempre está a mano. La personalidad está en los contornos reales de cada ciudad, sin una portada que retrase la consulta. La primera visita empieza en el mapa de Colombia, con las ciudades en orden alfabético y sin favorecer a ninguna; las siguientes abren la última elegida.

## Tokens

- Fondo: nube `#f5f8fb`.
- Texto: tinta `#15364a`.
- Contornos: azul cartográfico `#245b9c`.
- Selección: verde río `#167c68`.
- Selección suave: `#d6efe9`.
- Separadores: `#dae5ed`.
- Tipografía: Bahnschrift para la marca; Aptos/Segoe UI para lectura e interfaz. Fuentes del sistema, sin servicios externos.

## Estructura

Todo el contenido se alinea a la izquierda. En escritorio la lista está al lado del mapa; en móvil, debajo. El barrio seleccionado tiene una ficha con procedencia y enlace compartible.

```text
Escritorio
+---------------------------------------------------+
| barrios-colombia    Neiva, Huila       Acerca de    |
+-------------------+-------------------------------+
| Buscar barrio     |                               |
| Ciudad y comuna   |       Mapa de la ciudad        |
|                   |                               |
| Lista / selección |        Contorno seleccionado  |
|                   |                               |
+-------------------+-------------------------------+

Móvil
+---------------------------+
| barrios-colombia  Fuentes  |
+---------------------------+
|           Mapa            |
|                           |
+---------------------------+
| Buscar, ciudad y comuna   |
| Lista / selección         |
+---------------------------+
```

## Revisión antes de construir

Se descarta una portada de producto con métricas y tarjetas repetidas: el trabajo del usuario empieza escribiendo un barrio. El único acento fuerte es el contorno seleccionado. Las cifras se describen como áreas de la fuente y no como barrios certificados. Los estados sin resultados orientan a cambiar la búsqueda o el filtro.

La interfaz debe soportar teclado, foco visible, pantallas pequeñas, reducción de movimiento, errores de datos y fallos del proveedor de teselas.
