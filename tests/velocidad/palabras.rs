use std::collections::HashMap;
fn main() {
    let mut veces: HashMap<String, i64> = HashMap::new();
    for i in 0..3_000_000i64 { *veces.entry(format!("clave{}", i * 7919 % 50000)).or_insert(0) += 1 }
    println!("{}", veces.len() as i64 + veces["clave1"]);
}
