/// Integer division rounded half to even (banker's rounding).
///
/// Exact for any size: it works on [BigInt]. [denominator] must not be zero.
BigInt divHalfEven(BigInt numerator, BigInt denominator) {
  if (denominator == BigInt.zero) throw ArgumentError.value(denominator, 'denominator', 'must not be zero');
  var n = numerator;
  var d = denominator;
  if (d.isNegative) {
    n = -n;
    d = -d;
  }
  var q = n ~/ d; // truncates towards zero
  final r = n - q * d;
  final twice = r.abs() * BigInt.two;
  if (twice > d || (twice == d && q.isOdd)) {
    q += n.isNegative ? -BigInt.one : BigInt.one;
  }
  return q;
}

/// [BigInt] back to [int], failing instead of losing precision.
int toIntExact(BigInt v) {
  if (!v.isValidInt) throw RangeError('$v does not fit in an int');
  return v.toInt();
}
