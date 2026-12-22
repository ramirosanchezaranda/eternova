/** Casos que comparten las pruebas de siempre y la comparación de motores. */

/** Una acción de la biblioteca con un valor que no puede usar: qué traer, la llamada y el código del error. */
export const libraryErrors: [use: string, call: string, code: string][] = [
  ['repetir_texto de "textos"', 'repetir_texto("a", -1)', "N501"],
  ['repetir_texto de "textos"', 'repetir_texto("ab", 9007199254740991)', "N402"],
  ['completar de "textos"', 'completar("ab", 9007199254740991, "x")', "N402"],
  ['código_de de "textos"', 'código_de("ab")', "N501"],
  ['con_formato de "números"', "con_formato(9007199254740991.0, 1)", "N402"],
  ['con_formato de "números"', "con_formato(1, 7)", "N501"],
  ['logaritmo de "números"', "logaritmo(-1)", "N402"],
  ['exponencial de "números"', "exponencial(1000)", "N402"],
  ['fecha_larga, Fecha de "fechas"', "fecha_larga(Fecha(año: 2026, mes: 13, día: 40))", "N501"],
  ['fecha_a_texto, Fecha de "fechas"', "fecha_a_texto(Fecha(año: 2026, mes: 2, día: 30))", "N501"],
  ['día_de_semana, Fecha de "fechas"', "día_de_semana(Fecha(año: 9007199254740991, mes: 1, día: 1))", "N501"],
  ['sumar_días, Fecha de "fechas"', "sumar_días(Fecha(año: 2026, mes: 1, día: 1), 9007199254740991)", "N402"],
  ['momento_de de "fechas"', "momento_de(9007199254740991)", "N501"],
  ['entero_al_azar de "azar"', "entero_al_azar(5, 1)", "N501"],
  ['entero_al_azar de "azar"', "entero_al_azar(-9007199254740991, 1)", "N501"],
  ['elegir de "azar"\ndato xs: lista de entero = []', "elegir(xs)", "N501"]
];
