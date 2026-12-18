<?php

declare(strict_types=1);

namespace Chess\Http;

use Chess\Game\TrainingBoard;
use Chess\View\View;
use InvalidArgumentException;

/** Practice board. It renders and moves a position; it does not touch a match. */
final class TrainController
{
    public function __construct(private readonly View $view)
    {
    }

    public function show(Request $request): Response
    {
        return Response::html($this->view->render('entrenar', [
            'title' => 'Entrenar',
            'bodyClass' => 'game-page',
            'board' => TrainingBoard::start()->payload(),
        ]));
    }

    public function move(Request $request): Response
    {
        $fen = $request->bodyParam('fen');
        if ($fen === null) {
            return Response::json([
                'error' => 'invalid_input',
                'message' => 'A position is required.',
            ], 422);
        }

        try {
            $board = TrainingBoard::fromFen($fen);
        } catch (InvalidArgumentException) {
            return Response::json([
                'error' => 'invalid_input',
                'message' => 'That position cannot be read.',
            ], 422);
        }

        $uci = $request->bodyParam('uci');
        if ($uci === null) {
            return Response::json([
                'error' => 'malformed_move',
                'message' => 'That is not a move this board understands.',
                'fen' => $board->fen(),
            ], 422);
        }

        $next = $board->play($uci);
        if ($next === null) {
            return Response::json([
                'error' => 'illegal_move',
                'message' => 'That move is not legal in this position.',
                'fen' => $board->fen(),
            ], 422);
        }

        return Response::json($next->payload());
    }
}
