# Legacy core tests

These tests came from the retired PartyWallet repo (`107e8bff`) with the protocol packages. They exercise that repo's core layer (fees, PSBT, pending journal, Dogeparty history rows, token info, protocol chains), which the fork does not carry. No test config runs them. PW-017 ports the parts of that layer the fork needs for compose, sign and broadcast, then moves each test back under `test/unit/` as its import resolves.
