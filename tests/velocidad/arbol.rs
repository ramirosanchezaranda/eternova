struct Rama { izq: Arbol, valor: i64, der: Arbol }
type Arbol = Option<Box<Rama>>;
fn poner(mut a: &mut Arbol, v: i64) {
    while let Some(rama) = a {
        if v == rama.valor { return }
        a = if v < rama.valor { &mut rama.izq } else { &mut rama.der };
    }
    *a = Some(Box::new(Rama { izq: None, valor: v, der: None }));
}
fn sumar(a: &Arbol) -> i64 { a.as_ref().map_or(0, |r| sumar(&r.izq) + r.valor + sumar(&r.der)) }
fn main() {
    let (mut a, mut x) = (None, 1i64);
    for _ in 0..200_000 {
        x = x * 48271 % 2147483647;
        poner(&mut a, x);
    }
    println!("{}", sumar(&a));
}
