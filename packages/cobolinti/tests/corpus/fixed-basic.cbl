       IDENTIFICATION DIVISION.
       PROGRAM-ID. FIXBASIC.
       AUTHOR. J WOEHR.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 WS-COUNT       PIC 9(4) COMP.
       01 WS-NAME        PIC X(20).
       01 WS-UNUSED      PIC X(5).
       01 WS-TABLE.
          05 WS-ENTRY    PIC X(10) OCCURS 10 TIMES.
       77 WS-LEVEL77     PIC 9.
       PROCEDURE DIVISION.
       MAIN-PARA.
           MOVE 0 TO WS-COUNT.
           MOVE 'ABC' TO WS-NAME.
           PERFORM LOOP-PARA THRU LOOP-EXIT.
           GO TO END-PARA.
       LOOP-PARA.
           ADD 1 TO WS-COUNT.
           IF WS-COUNT < 10
               GO TO LOOP-PARA.
       LOOP-EXIT.
           EXIT.
       END-PARA.
           DISPLAY WS-NAME.
           STOP RUN.
