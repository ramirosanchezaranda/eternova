fn main() {
    let tope = 20_000_000;
    let mut primo = vec![true; tope];
    let mut total = 0;
    for i in 2..tope {
        if !primo[i] { continue }
        total += 1;
        for j in (i * i..tope).step_by(i) { primo[j] = false }
    }
    println!("{total}");
}
