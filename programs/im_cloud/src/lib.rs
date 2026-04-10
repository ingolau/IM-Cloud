pub fn add(left: u64, right: u64) -> u64 {
    left.checked_add(right).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_works() {
        let result = add(2, 2);
        assert_eq!(result, 4);
    }

    #[test]
    fn test_add_zero() {
        assert_eq!(add(0, 5), 5);
        assert_eq!(add(10, 0), 10);
        assert_eq!(add(0, 0), 0);
    }

    #[test]
    fn test_add_max() {
        assert_eq!(add(u64::MAX, 0), u64::MAX);
        assert_eq!(add(u64::MAX - 1, 1), u64::MAX);
    }

    #[test]
    fn test_add_overflow() {
        assert_eq!(add(u64::MAX, 1), u64::MAX);
    }
}
