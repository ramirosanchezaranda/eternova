fn main() {
    let (mut n, mut i) = (0i64, 0i64);
    while i < 100_000_000 {
        i += 1;
        if i % 3 == 0 || i % 5 == 0 { n += i }
    }
    println!("{n}");
}
