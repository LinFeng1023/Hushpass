pragma circom 2.2.3;

include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/poseidon.circom";

// Prove a pass against a fixed campaign rule. Counts above the threshold
// and each individual duration remain private. There is no public "failure".
template SleepWeek() {
    signal input minutes[7];
    signal input salt;
    signal input challenge;
    signal output commitment;

    signal output sessionTag;

    // The source can sign this commitment once. A second hash ties each
    // presentation to a fresh verifier-issued challenge using the same salt.
    component bind = Poseidon(8);
    bind.inputs[0] <== salt;
    component session = Poseidon(2);
    session.inputs[0] <== challenge;
    session.inputs[1] <== salt;
    sessionTag <== session.out;

    component bits[7];
    component bounded[7];
    component enough[7];
    var count = 0;
    for (var i = 0; i < 7; i++) {
        // Comparators expect unsigned inputs of the advertised width.
        bits[i] = Num2Bits(11);
        bits[i].in <== minutes[i];
        bounded[i] = LessEqThan(11);
        bounded[i].in[0] <== minutes[i];
        bounded[i].in[1] <== 1440;
        bounded[i].out === 1;

        enough[i] = GreaterEqThan(11);
        enough[i].in[0] <== minutes[i];
        enough[i].in[1] <== 420;
        count += enough[i].out;
        bind.inputs[i + 1] <== minutes[i];
    }

    component passes = GreaterEqThan(3);
    passes.in[0] <== count;
    passes.in[1] <== 5;
    passes.out === 1;
    commitment <== bind.out;
}

component main { public [challenge] } = SleepWeek();
