       IDENTIFICATION DIVISION.
       PROGRAM-ID. FIXALTER.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-CODE        PIC 9(2) COMP.
       01 WS-RESULT      PIC S9(7)V99.
       PROCEDURE DIVISION.
       MAIN-PARA.
           ALTER PARA-A TO PROCEED TO PARA-B.
           COMPUTE WS-RESULT = WS-CODE * 2.
           EXAMINE WS-CODE REPLACING ALL '0' BY '1'.
           IF WS-CODE = 1 OR 2
               DISPLAY 'ONE OR TWO'
           END-IF.
           EVALUATE WS-CODE
               WHEN 1 PERFORM PARA-A
               WHEN 2 PERFORM PARA-B
           END-EVALUATE.
           MOVE CORRESPONDING WS-CODE TO WS-RESULT.
           STOP RUN.
       PARA-A.
           NEXT SENTENCE.
       PARA-B.
           DISPLAY 'B'.
