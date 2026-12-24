pub type Datum {
  //     ^ definition.class
  owner: ByteArray,
}

pub type Redeemer {
  //     ^ definition.enum
  Claim
  // <- definition.constant
}

pub type Alias = ByteArray
//       ^ definition.type

const deadline: Int = 1
//    ^ definition.constant

fn signed(tx) {
// ^ definition.function
  list.has(tx.signatories)
  //    ^ reference.call
}

validator vesting {
//        ^ definition.class
  spend(datum, redeemer, input, tx) {
// ^ definition.method
    signed(tx)
  //^ reference.call
  }
}

test claims() {
//   ^ definition.function
  True
}

bench grows(x via fuzz.int()) {
//    ^ definition.function
  x
}
