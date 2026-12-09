// Textos de reglas (se muestran en ventanas desde el menú y la pantalla de inicio).

export const RULES = {
  mc: `
    <h2>Misión Cumplida</h2>
    <p><b>Cooperativo, 1 a 4 jugadores.</b> Entre todos deben cumplir todas las misiones antes de que se acabe el mazo.</p>
    <h3>Cómo se juega</h3>
    <ul>
      <li>Hay <b>4 montones</b> en fila. Cada jugador tiene <b>4 cartas</b> en la mano.</li>
      <li>En tu turno juegas <b>una carta</b> sobre un montón, pero solo si coincide con la carta de arriba en <b>color o en número</b>.</li>
      <li>Luego robas hasta volver a tener 4 cartas.</li>
      <li>Si, con la nueva carta, las 4 cartas de arriba cumplen una misión visible, ¡se cumple! Se retira y entra otra.</li>
    </ul>
    <h3>Leer las misiones</h3>
    <ul>
      <li>Las misiones miran <b>solo las 4 cartas de arriba</b>, en fila.</li>
      <li><b>Adyacentes</b>: una junto a la otra. <b>No adyacentes</b>: con alguna carta en medio. <b>Alternas</b>: una sí, una no (1ª y 3ª, o 2ª y 4ª).</li>
      <li>"Suman el doble / igual que": los dos colores deben estar presentes.</li>
      <li>"Hay tres cartas…": exactamente tres. Escalera de tres: números consecutivos seguidos (sube o baja); de cuatro: en cualquier orden.</li>
    </ul>
    <h3>Comunicación</h3>
    <p>No se puede decir qué cartas tienes. Sí puedes avisar de que <b>no jueguen en un montón</b> porque piensas cerrar una misión ahí.</p>
    <h3>Fin de la partida</h3>
    <ul>
      <li><b>Ganan</b> si cumplen todas las misiones.</li>
      <li><b>Pierden</b> si se acaba el mazo, o si a alguien le toca y no tiene ninguna carta que pueda jugar.</li>
    </ul>`,

  ms: `
    <h2>Misión Secreta</h2>
    <p><b>Roles ocultos, 4 a 10 jugadores.</b> Los <b>ingenieros</b> quieren construir el robot. Los <b>saboteadores</b> quieren que no lo logren.</p>
    <h3>Cómo se juega</h3>
    <ul>
      <li>Cada quien recibe una <b>identidad secreta</b> y 3 cartas de icono. Mantén pulsada tu carta de identidad para verla.</li>
      <li>En tu turno haces <b>una</b> de estas acciones y luego robas hasta tener 3:
        <ul><li><b>Poner</b> una carta boca abajo en una pieza del robot.</li><li><b>Descartar</b> una carta, boca arriba (todos la ven).</li></ul>
      </li>
      <li>Cada pieza pide ciertos iconos (engranaje, enchufe, rayo). Cuando se llenan todos sus huecos, las cartas se <b>barajan y se revelan</b>.</li>
      <li>Si los iconos coinciden exactamente, la pieza queda <b>construida</b> (se ve completa, sin transparencia). Si no, esas cartas se descartan y la pieza vuelve a empezar.</li>
      <li>Las cartas <b>X</b> no sirven en ninguna pieza: arruinan lo que toquen.</li>
    </ul>
    <h3>Saboteadores</h3>
    <p>1 saboteador con 4 jugadores, 2 con 5 a 7 y 3 con 8 a 10. Por defecto los saboteadores se conocen entre sí.</p>
    <h3>Fin de la partida</h3>
    <ul>
      <li><b>Ganan los ingenieros</b> si se construyen las 4 piezas.</li>
      <li><b>Ganan los saboteadores</b> si se agotan las cartas sin lograrlo.</li>
    </ul>
    <p>Hablen, sospechen, defiéndanse… Cuando se revela una pieza ven quién puso cartas en ella (pero no cuál puso cuál).</p>`,
};
