       IDENTIFICATION DIVISION.
       PROGRAM-ID. FIXFILE.
       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
           SELECT INFILE ASSIGN TO DISK-INFILE
               ORGANIZATION IS SEQUENTIAL.
           SELECT OUTFILE ASSIGN TO DISK-OUTFILE
               ORGANIZATION IS SEQUENTIAL.
       DATA DIVISION.
       FILE SECTION.
       FD INFILE.
       01 IN-REC          PIC X(80).
       FD OUTFILE.
       01 OUT-REC         PIC X(80).
       WORKING-STORAGE SECTION.
       01 WS-EOF          PIC X VALUE 'N'.
       PROCEDURE DIVISION.
       MAIN-PARA.
           OPEN INPUT INFILE
                OUTPUT OUTFILE.
           PERFORM UNTIL WS-EOF = 'Y'
               READ INFILE
                   AT END MOVE 'Y' TO WS-EOF
                   NOT AT END
                       MOVE IN-REC TO OUT-REC
                       WRITE OUT-REC
               END-READ
           END-PERFORM.
           CLOSE INFILE OUTFILE.
           GOBACK.
