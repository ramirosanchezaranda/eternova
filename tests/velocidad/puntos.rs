struct Punto { x: f64, z: f64, vx: f64 }
fn main() {
    let mut ps: Vec<Punto> = (0..1000).map(|i| Punto { x: i as f64 / 10.0, z: 0.0, vx: 1.0 }).collect();
    for _ in 0..10000 {
        for p in &mut ps {
            let (x, vx) = (p.x, p.vx);
            p.vx = vx - x * 0.01;
            p.x = x + vx * 0.01;
            p.z += x * vx;
        }
    }
    println!("{}", ps.iter().map(|p| p.z).sum::<f64>());
}
