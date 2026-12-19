<?php

declare(strict_types=1);

namespace App\Controller;

use App\Http\Json;
use App\Http\RequestInput;
use Chess\Game\TrainingBoard;
use InvalidArgumentException;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class TrainController extends AbstractController
{
    #[Route('/entrenar', name: 'train', methods: ['GET'])]
    public function show(): Response
    {
        return $this->render('entrenar.html.twig', [
            'title' => 'Entrenar',
            'bodyClass' => 'game-page',
            'board' => TrainingBoard::start()->payload(),
        ]);
    }

    #[Route('/api/entrenar/moves', name: 'train_move', methods: ['POST'])]
    public function move(Request $request): Response
    {
        $fen = RequestInput::bodyParam($request, 'fen');
        if ($fen === null) {
            return Json::payload([
                'error' => 'invalid_input',
                'message' => 'A position is required.',
            ], 422);
        }

        try {
            $board = TrainingBoard::fromFen($fen);
        } catch (InvalidArgumentException) {
            return Json::payload([
                'error' => 'invalid_input',
                'message' => 'That position cannot be read.',
            ], 422);
        }

        $uci = RequestInput::bodyParam($request, 'uci');
        if ($uci === null) {
            return Json::payload([
                'error' => 'malformed_move',
                'message' => 'That is not a move this board understands.',
                'fen' => $board->fen(),
            ], 422);
        }

        $next = $board->play($uci);
        if ($next === null) {
            return Json::payload([
                'error' => 'illegal_move',
                'message' => 'That move is not legal in this position.',
                'fen' => $board->fen(),
            ], 422);
        }

        return Json::payload($next->payload());
    }
}
